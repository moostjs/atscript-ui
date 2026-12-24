import type { WfState } from "@moostjs/event-wf";
import { describe, expect, it, vi } from "vite-plus/test";

import { AsWfStore } from "../store/wf-store";
import { ShadowWfStateRecord } from "./fixtures/test-wf-state-shadow.as";
import { setupStore } from "./helpers";

/*
 * A run that pauses again is stored under the SAME handle. So between the read and the write of one
 * request, another one can consume the state and store its successor. A row is then only touched
 * when it is still the row that was read.
 */

const state = (attempts: number, context: Record<string, unknown> = {}): WfState =>
  ({ schemaId: "code", context: { attempts, ...context }, indexes: [0] }) as WfState;

const attempts = (entry: { state: WfState } | null) =>
  (entry?.state.context as { attempts: number } | undefined)?.attempts;

/** Gives every state of a handle the same primary key. */
class OwnKeyStore extends AsWfStore {
  protected override buildSetPayload(...args: Parameters<AsWfStore["buildSetPayload"]>) {
    return { ...super.buildSetPayload(...args), id: `key-of-${args[0]}` };
  }
}

describe.each([
  ["a generated key", AsWfStore],
  ["a key every state of the handle shares", OwnKeyStore],
])("AsWfStore: a state stored again under the handle — %s", (_key, Store) => {
  /** The clock stands still: every write falls in the same millisecond. */
  const setup = async () => {
    const { table } = await setupStore();
    return { table, store: new Store({ table: table as never, clock: { now: () => 1000 } }) };
  };

  /** Runs `between` once, right before the next `method` call reaches the table. */
  function interleave(
    table: object,
    method: "deleteMany" | "updateMany",
    between: () => Promise<unknown>,
  ) {
    const target = table as Record<string, (...args: unknown[]) => Promise<unknown>>;
    const original = target[method]!.bind(table);
    vi.spyOn(target, method).mockImplementationOnce(async (...args) => {
      await between();
      return original(...args);
    });
  }

  it("a consume that read the state before takes nothing and leaves the new state", async () => {
    const { store, table } = await setup();
    await store.set("h", state(1));
    interleave(table, "deleteMany", async () => {
      expect(attempts(await store.getAndDelete("h"))).toBe(1);
      await store.set("h", state(2));
    });
    expect(await store.getAndDelete("h")).toBeNull();
    expect(attempts(await store.getAndDelete("h"))).toBe(2);
  });

  it("also when the state was overwritten without being consumed", async () => {
    const { store, table } = await setup();
    await store.set("h", state(1));
    interleave(table, "deleteMany", () => store.set("h", state(2)));
    expect(await store.getAndDelete("h")).toBeNull();
    expect(attempts(await store.get("h"))).toBe(2);
  });

  it("a read of an expired state does not delete the one stored since", async () => {
    const { store, table } = await setup();
    await store.set("h", state(1), 999);
    let deleted: Promise<unknown> | undefined;
    interleave(table, "deleteMany", () => (deleted = store.set("h", state(2), 5000)));
    expect(await store.get("h")).toBeNull();
    await deleted;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
    expect(attempts(await store.get("h"))).toBe(2);
  });

  it("parallel requests that consume, count and store lose no attempt", async () => {
    const { store, table } = await setup();
    await store.set("h", state(0));
    // the way to the database takes a different time for each request
    const deleteMany = table.deleteMany.bind(table);
    let calls = 0;
    vi.spyOn(table, "deleteMany").mockImplementation(async (...args) => {
      for (let turns = (calls++ % 5) * 3; turns > 0; turns--) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
      return deleteMany(...args);
    });
    let counted = 0;
    const request = async () => {
      for (let i = 0; i < 20; i++) {
        const entry = await store.getAndDelete("h");
        if (entry) {
          counted++;
          await store.set("h", state(attempts(entry)! + 1));
        }
      }
    };
    await Promise.all(Array.from({ length: 8 }, request));
    expect(attempts(await store.get("h"))).toBe(counted);
  });
});

describe("AsWfStore.heal", () => {
  it("does not write the shadow columns of a state over its successor", async () => {
    const { store, table } = await setupStore({ record: ShadowWfStateRecord });
    await store.set("h", state(1, { approver: "alice" }));
    const updateMany = table.updateMany.bind(table);
    vi.spyOn(table, "updateMany").mockImplementationOnce(async (...args) => {
      await store.getAndDelete("h");
      await store.set("h", state(2, { approver: "bob" }));
      return updateMany(...args);
    });
    await store.heal();
    expect((await table.findOne({ filter: { handle: "h" } }))?.approver).toBe("bob");
  });
});

describe("AsWfStore: a scoped findRow", () => {
  it("consumes only the row it found", async () => {
    const { store, table } = await setupStore();
    class Scoped extends AsWfStore {
      protected override async findRow(handle: string) {
        return (await this.table.findOne({ filter: { handle, createdBy: "me" } })) as never;
      }
    }
    const scoped = new Scoped({ table: table as never, actor: () => "me" });
    await scoped.set("mine", state(1));
    await store.set("other", state(1));
    expect(attempts(await scoped.getAndDelete("mine"))).toBe(1);
    expect(await scoped.getAndDelete("other")).toBeNull();
    expect(attempts(await store.get("other"))).toBe(1);
  });

  it("without the columns that say which row it found, a consume fails and takes nothing", async () => {
    const { store, table } = await setupStore();
    class Partial extends AsWfStore {
      protected override async findRow(handle: string) {
        const found = await this.table.findOne({
          filter: { handle },
          controls: { $select: ["schemaId", "state", "createdAt"] },
        });
        return found as never;
      }
    }
    await store.set("h", state(1));
    await expect(new Partial({ table: table as never }).getAndDelete("h")).rejects.toThrow(
      'findRow() must return the whole row, "',
    );
    expect(attempts(await store.get("h"))).toBe(1);
  });
});
