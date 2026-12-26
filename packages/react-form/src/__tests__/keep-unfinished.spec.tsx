import { type Client, VersionMismatchError } from "@atscript/db-client";
import { StrictMode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AsForm, useAsForm, useAsFormDef, type AsFormHandle } from "../index";
import { KeptEditor } from "./fixtures/kept-editor";
import { KeptOrder } from "./fixtures/kept-order.as";
import { readKept } from "./fixtures/kept-work";
import { types } from "./form-helpers";
import { button, click, render, settle, type as typeIn } from "./helpers";

/**
 * The recipe of docs/forms/keep-unfinished.md from start to end: an app keeps the order as it was
 * loaded and the data of the form, closes the form, and goes on later, when somebody else may have
 * changed the order. Our part is `rebase(base)`, then `rebaseOnto(row)`.
 */

type Row = Omit<Partial<KeptOrder>, "note" | "trackingCode" | "due"> & {
  note?: string | null;
  trackingCode?: string | null;
  due?: string | null;
};

const LOADED: Row = {
  id: 17,
  note: "Ring twice",
  trackingCode: null, // as a database gives it
  due: "2027-01-15",
  fee: 1999,
  shipTo: { city: "Oslo", street: "Storgata 1" },
  gift: { card: "Happy birthday" },
  lines: [
    { product: "Teapot", pieces: 2 },
    { product: "Cup", pieces: 6 },
  ],
  version: 3,
};

/** One order: refuses a patch with an old version, and gives out what it has as JSON does. */
function server(row?: Row) {
  let stored = row && structuredClone(row);
  const update = vi.fn(async ({ id: _id, $cas, ...fields }: any) => {
    if ($cas?.version !== stored!.version) {
      throw new VersionMismatchError(409, {
        message: "Version mismatch",
        statusCode: 409,
        kind: "version_mismatch",
        currentVersion: stored!.version,
      } as never);
    }
    for (const [name, value] of Object.entries(fields as Record<string, any>)) {
      const field = value?.$replace ?? value;
      const before = (stored as any)[name];
      (stored as any)[name] =
        field && typeof field === "object" && !Array.isArray(field)
          ? { ...before, ...field }
          : field;
    }
    stored!.version! += 1;
  });
  const insert = vi.fn(async (_order: unknown) => ({ insertedId: 1 }));
  return {
    client: {
      one: async () => stored && structuredClone(stored),
      update,
      insert,
    } as unknown as Client<typeof KeptOrder>,
    update,
    insert,
    stored: () => stored,
    /** Somebody else saves. */
    change: (fields: Row) => (stored = { ...stored, ...fields, version: stored!.version! + 1 }),
  };
}

const open = async (client: Client<typeof KeptOrder>, id?: number) => {
  const page = await render(<KeptEditor id={id} client={client} />);
  await settle();
  return page;
};
type Page = Awaited<ReturnType<typeof open>>;
/** The input with this name, in a list that of the row `at`. */
const input = (page: Page, name: string, at = 0) =>
  page.container.querySelectorAll<HTMLInputElement>(`[name="${name}"]`)[at]!;
const type = (page: Page, name: string, text: string, at?: number) =>
  typeIn(input(page, name, at), text);
const notice = (page: Page) => page.container.querySelector(".notice")!.textContent;
const submit = async (page: Page) => {
  page.container.querySelector("form")!.requestSubmit();
  await settle();
};

beforeEach(() => localStorage.clear());
describe("a stored order", () => {
  it("goes on after somebody else has saved: one conflict, and a patch with the new version", async () => {
    const { client, update, change, stored } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "note", "Ring three times");
    await type(first, "trackingCode", "NO-1");
    await type(first, "pieces", "8", 1);
    first.unmount();
    expect(readKept("order:17")).toEqual({
      base: LOADED,
      data: {
        ...LOADED,
        note: "Ring three times",
        trackingCode: "NO-1",
        lines: [LOADED.lines![0], { product: "Cup", pieces: 8 }],
      },
    });

    change({ note: "Use the bell", due: "2027-02-01" });
    const second = await open(client, 17);
    expect(input(second, "note").value).toBe("Ring three times");
    expect(input(second, "trackingCode").value).toBe("NO-1");
    expect(input(second, "pieces", 1).value).toBe("8");
    expect(notice(second)).toBe("Changed by somebody else too: note");

    await submit(second);
    expect(update.mock.calls).toEqual([
      [
        {
          id: 17,
          note: "Ring three times",
          trackingCode: "NO-1",
          lines: { $replace: [LOADED.lines![0], { product: "Cup", pieces: 8 }] },
          $cas: { version: 4 },
        },
      ],
    ]);
    expect(stored()).toMatchObject({ note: "Ring three times", due: "2027-02-01", version: 5 });
    expect(localStorage.length).toBe(0);
  });

  it("goes on when nobody else was there, with the version it had", async () => {
    const { client, update } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "note", "Ring three times");
    first.unmount();
    const second = await open(client, 17);
    expect(notice(second)).toBe("You go on where you stopped.");
    await submit(second);
    expect(update.mock.calls).toEqual([
      [{ id: 17, note: "Ring three times", $cas: { version: 3 } }],
    ]);
  });

  it("the list is one field: changed by both, it is one conflict", async () => {
    const { client, change } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "pieces", "8", 1);
    first.unmount();
    change({ lines: [{ product: "Teapot", pieces: 1 }] });
    const second = await open(client, 17);
    expect(notice(second)).toBe("Changed by somebody else too: lines");
    expect(input(second, "pieces", 1).value).toBe("8");
  });

  it("an emptied field, an amount in cents, a changed object and a removed one come back as changes", async () => {
    const { client, update, change } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "note", "");
    await type(first, "street", "Storgata 2");
    await click(button(first.container, "Unset Gift"));
    await type(first, "fee", "25.00");
    input(first, "fee").blur();
    await settle();
    first.unmount();
    expect(readKept("order:17")!.data.fee).toBe(2500);
    change({ shipTo: { city: "Bergen", street: "Storgata 1" } });
    const second = await open(client, 17);
    expect(input(second, "city").value).toBe("Bergen");
    expect(notice(second)).toBe("You go on where you stopped.");
    await submit(second);
    expect(update.mock.calls[0]![0]).toEqual({
      id: 17,
      note: "",
      fee: 2500,
      gift: null,
      shipTo: { city: "Bergen", street: "Storgata 2" },
      $cas: { version: 4 },
    });
  });

  it("is kept a moment after typing, and forgotten when the edit is taken back", async () => {
    const { client } = server(LOADED);
    const page = await open(client, 17);
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    await type(page, "note", "Ring");
    await type(page, "note", "Ring three times");
    expect(localStorage.length).toBe(0);
    await wait(1100);
    expect(readKept("order:17")!.data.note).toBe("Ring three times");
    await type(page, "note", "Ring twice");
    await wait(1100);
    expect(localStorage.length).toBe(0);
  });

  it("in StrictMode, where React runs each effect twice, it is the same", async () => {
    const { client, update, change } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "note", "Ring three times");
    first.unmount();
    change({ note: "Use the bell", due: "2027-02-01" });
    const second = await render(
      <StrictMode>
        <KeptEditor id={17} client={client} />
      </StrictMode>,
    );
    expect(notice(second)).toBe("Changed by somebody else too: note");
    await submit(second);
    expect(update.mock.calls).toEqual([
      [{ id: 17, note: "Ring three times", $cas: { version: 4 } }],
    ]);
    second.unmount();
    expect(localStorage.length).toBe(0);
  });

  it("only looked at, leaves nothing behind", async () => {
    const { client } = server(LOADED);
    (await open(client, 17)).unmount();
    expect(localStorage.length).toBe(0);
  });

  it("after a save the base is the saved order, so what is typed next is kept with the new version", async () => {
    const { client, update } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "note", "Ring three times");
    await submit(first);
    await type(first, "trackingCode", "NO-1");
    first.unmount();
    expect(readKept("order:17")!.base).toMatchObject({ note: "Ring three times", version: 4 });
    const second = await open(client, 17);
    expect(notice(second)).toBe("You go on where you stopped.");
    await submit(second);
    expect(update.mock.calls[1]).toEqual([{ id: 17, trackingCode: "NO-1", $cas: { version: 4 } }]);
  });

  it("a refused save is kept with the row that was read then: the conflict is told once", async () => {
    const { client, update, change } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "note", "Ring three times");
    change({ note: "Use the bell" });
    await submit(first);
    expect(notice(first)).toBe("Changed by somebody else too: note");
    first.unmount();
    const second = await open(client, 17);
    expect(notice(second)).toBe("You go on where you stopped.");
    await submit(second);
    expect(update.mock.calls[1]).toEqual([
      { id: 17, note: "Ring three times", $cas: { version: 4 } },
    ]);
  });

  it("a secret is not kept, and the stored one stays", async () => {
    const { client, update } = server(LOADED);
    const first = await open(client, 17);
    await type(first, "apiKey", "s3cret");
    await type(first, "note", "Ring three times");
    first.unmount();
    expect(localStorage.getItem("order:17")).not.toContain("s3cret");
    const second = await open(client, 17);
    expect(input(second, "apiKey").value).toBe("");
    await submit(second);
    expect(update.mock.calls[0]![0]).not.toHaveProperty("apiKey");
  });
});

describe("a new order", () => {
  it("goes on, and is forgotten once it is stored", async () => {
    const { client, insert } = server();
    const first = await open(client);
    await type(first, "note", "Ring twice");
    await type(first, "city", "Oslo");
    first.unmount();
    expect(readKept("order:new")!.data).toMatchObject({
      note: "Ring twice",
      shipTo: { city: "Oslo" },
    });
    // Opened and left once more without a change: still there.
    (await open(client)).unmount();
    const second = await open(client);
    expect(input(second, "city").value).toBe("Oslo");
    await submit(second);
    expect(insert.mock.calls).toEqual([
      [expect.objectContaining({ note: "Ring twice", shipTo: { city: "Oslo" }, lines: [] })],
    ]);
    second.unmount();
    expect(localStorage.length).toBe(0);
  });
});

// WHY: `data` counts as loaded, as the docs say of the trap.
describe("data put back without `rebase(base)`", () => {
  it("counts as loaded, and the patch is empty", async () => {
    let form!: AsFormHandle<KeptOrder>;
    const typed = { ...LOADED, note: "Ring three times" } as unknown as KeptOrder;
    function Page({ onForm }: { onForm: (own: AsFormHandle<KeptOrder>) => void }) {
      const { def, formData } = useAsFormDef(KeptOrder, { data: typed, mode: "edit" });
      const own = useAsForm({ def, formData, trackChanges: true });
      onForm(own);
      return <AsForm form={own} types={types} />;
    }
    await render(<Page onForm={(own) => void (form = own)} />);
    expect([form.getState().isDirty, form.getPatch()]).toEqual([false, {}]);
    form.rebase(LOADED as KeptOrder);
    expect([form.getState().isDirty, form.getPatch()]).toEqual([
      true,
      { note: "Ring three times", $cas: { version: 3 } },
    ]);
  });
});
