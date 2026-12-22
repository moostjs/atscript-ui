import { describe, expect, it, vi } from "vitest";
import { confirmAction, triggerAction } from "./trigger-action";
import type { TTableActionInfo } from "@atscript/ui-table";
import type { ReactiveTableState } from "./types";

function makeAction(opts: Partial<TTableActionInfo> = {}): TTableActionInfo {
  return {
    name: "act",
    label: "Act",
    level: "row",
    processor: "backend",
    value: "/x",
    ...opts,
  };
}

function makeState(promptResolver: (msg: string) => Promise<boolean>): ReactiveTableState {
  // Only `prompt` and the row text `$1` reads are exercised — cast keeps the surface narrow.
  return {
    prompt: vi.fn(promptResolver),
    identifierText: (id: Record<string, unknown>) => String(id.id),
  } as unknown as ReactiveTableState;
}

describe("confirmAction", () => {
  it("resolves true immediately when the action declares no promptText", async () => {
    const state = makeState(async () => false); // would refuse, but never asked
    const ok = await confirmAction(state, makeAction(), {
      identifiers: [{ id: 1 }],
      preferredId: ["id"],
    });
    expect(ok).toBe(true);
    expect(state.prompt).not.toHaveBeenCalled();
  });

  it("forwards a string promptText with $1 / $N substitution", async () => {
    const state = makeState(async () => true);
    await confirmAction(state, makeAction({ promptText: "Block user $1 ($N selected)?" }), {
      identifiers: [{ id: "u1" }],
      preferredId: ["id"],
    });
    expect(state.prompt).toHaveBeenCalledWith("Block user u1 (1 selected)?", expect.any(Object));
  });

  it("picks the singular tuple form for at most one identifier", async () => {
    const state = makeState(async () => true);
    await confirmAction(
      state,
      makeAction({ promptText: ["Delete order $1?", "Delete $N orders?"] }),
      { identifiers: [{ id: "ORD-1" }], preferredId: ["id"] },
    );
    expect(state.prompt).toHaveBeenCalledWith("Delete order ORD-1?", expect.any(Object));
  });

  it("picks the plural tuple form for two or more identifiers", async () => {
    const state = makeState(async () => true);
    await confirmAction(
      state,
      makeAction({ promptText: ["Delete order $1?", "Delete $N orders?"] }),
      {
        identifiers: [{ id: "ORD-1" }, { id: "ORD-2" }, { id: "ORD-3" }],
        preferredId: ["id"],
      },
    );
    expect(state.prompt).toHaveBeenCalledWith("Delete 3 orders?", expect.any(Object));
  });

  it("falls back to singular when there are no identifiers (table-level)", async () => {
    const state = makeState(async () => true);
    await confirmAction(
      state,
      makeAction({ level: "table", promptText: ["Single $1", "Many $N"] }),
      { identifiers: [], preferredId: ["id"] },
    );
    expect(state.prompt).toHaveBeenCalledWith("Single ", expect.any(Object));
  });

  it("maps action intent to the prompt scope", async () => {
    const state = makeState(async () => true);
    await confirmAction(state, makeAction({ intent: "negative", promptText: "ok?" }), {
      identifiers: [{ id: 1 }],
      preferredId: ["id"],
    });
    expect(state.prompt).toHaveBeenCalledWith("ok?", { scope: "error" });
  });
});

function gestureState() {
  const invoke = vi.fn(async () => ({ ok: true }));
  const state = {
    prompt: vi.fn(async () => true),
    requestActionInput: vi.fn(async () => ({})),
    actions: { invoke },
    tableDef: { value: { preferredId: ["id"] } },
  } as unknown as ReactiveTableState;
  return { state, invoke };
}

describe("triggerAction", () => {
  it("is a no-op on a disabled action (no prompt, no form, no invoke)", async () => {
    const disabled = makeAction({ name: "ship", disabledReason: "Order already shipped" });
    const { state, invoke } = gestureState();
    await triggerAction(state, { ...disabled, promptText: "Sure?" });
    await triggerAction(state, { ...disabled, inputForm: { name: "f", url: "/f" } } as never);
    expect(state.prompt).not.toHaveBeenCalled();
    expect(state.requestActionInput).not.toHaveBeenCalled();
    expect(invoke).not.toHaveBeenCalled();
  });
});
