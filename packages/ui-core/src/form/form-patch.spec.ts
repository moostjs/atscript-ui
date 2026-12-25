import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createFormDef, deepClone, getUiTexts } from "@atscript/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { isReactive, reactive, ref } from "vue";
import { MultiFieldForm } from "../__tests__/fixtures/defaults-form.as";
import { RelatedOrder } from "../__tests__/fixtures/related-rows.as";
import { SaveForm, SaveValueForm, SaveVersionedForm } from "../__tests__/fixtures/save-form.as";
import { createForm } from "./create-form";
import { createAsFormPatch } from "./form-patch";

function track(value?: Record<string, unknown>) {
  const def = createFormDef(MultiFieldForm);
  const data = reactive<Record<string, unknown>>({ value });
  return {
    data,
    tracker: createAsFormPatch(
      () => def,
      () => data,
    ),
  };
}

describe("createAsFormPatch", () => {
  it("a loaded row becomes the baseline while started only, and at the next start", () => {
    const { data, tracker } = track({ name: "", age: 0 });
    data.value = { name: "Alice", age: 30 };
    expect(tracker.handle.isDirty.value).toBe(true);

    const stop = tracker.start();
    expect(tracker.handle.isDirty.value).toBe(false);
    data.value = { name: "Bob", age: 31 };
    expect(tracker.handle.isDirty.value).toBe(false);

    stop();
    data.value = { name: "Carol", age: 32 };
    expect(tracker.handle.isDirty.value).toBe(true);
    tracker.start();
    expect(tracker.handle.isDirty.value).toBe(false);
  });

  it("a restart keeps the edits and their baseline", () => {
    const { data, tracker } = track({ name: "Alice", age: 30 });
    const stop = tracker.start();
    (data.value as { name: string }).name = "Bob";
    stop();
    tracker.start();
    expect(tracker.handle.getPatch()).toEqual({ name: "Bob" });
  });
});

/** An edit form of a stored row, running; `row` is its data, as the user changes it. */
function editing<T extends object>(type: TAtscriptAnnotatedType, stored: T) {
  const def = createFormDef(type, { mode: "edit" });
  const data = reactive({ value: deepClone(stored) }) as { value: T };
  const form = createForm<{ value: T }>(
    { def: () => def, formData: () => data, trackChanges: () => true },
    { texts: getUiTexts() },
  );
  form.start();
  return { form, data, patch: form.patch! };
}

const stored = () => ({
  name: "A",
  address: { city: "Oslo", zip: "0150" },
  billing: { city: "Bergen" } as { city: string } | undefined,
  lines: [
    { sku: "x", qty: 1 },
    { sku: "y", qty: 2 },
  ],
  notes: [{ text: "one" }],
  tags: ["a", "b"],
  payment: { kind: "card", digits: "11" } as Record<string, string>,
});

describe("rebase(snapshot): a save during which the user goes on", () => {
  /** The user saves `edit`, and does `meanwhile` until the answer. */
  function save(
    edit: (row: ReturnType<typeof stored>) => void,
    meanwhile: (row: ReturnType<typeof stored>) => void,
  ) {
    const editor = editing(SaveForm, stored());
    const { data, patch } = editor;
    edit(data.value);
    const sent = deepClone(data);
    meanwhile(data.value);
    const typed = deepClone(data);
    patch.rebase(sent);
    expect(data).toEqual(typed);
    return { ...editor, sent, typed };
  }
  const toB = (row: { name: string }) => (row.name = "B");

  it("is clean when nothing was changed meanwhile", () => {
    const { patch } = save(toB, () => {});
    expect([patch.isDirty.value, patch.getPatch()]).toEqual([false, {}]);
  });

  it("the value from before the save, typed again, is an edit, and sent by the next save", () => {
    const { data, sent, patch } = save(toB, (row) => (row.name = "A"));
    const { conflicts } = patch.rebaseOnto({ value: deepClone(sent.value) });
    expect(data.value.name).toBe("A");
    expect(conflicts).toEqual([]);
    expect(patch.isDirtyPath("name")).toBe(true);
    expect(patch.getPatch()).toEqual({ name: "A" });
  });

  it("newer text is an edit", () => {
    const { patch } = save(toB, (row) => (row.name = "C"));
    expect(patch.getPatch()).toEqual({ name: "C" });
  });

  it.each<[string, (row: ReturnType<typeof stored>) => void, Record<string, unknown>]>([
    [
      "a row added to a keyed array",
      (row) => row.lines.push({ sku: "z", qty: 3 }),
      { lines: { $insert: [{ sku: "z", qty: 3 }] } },
    ],
    [
      "a row of a keyed array removed",
      (row) => row.lines.splice(0, 1),
      { lines: { $remove: [{ sku: "x" }] } },
    ],
    [
      "a row of a keyed array edited",
      (row) => (row.lines[1]!.qty = 5),
      { lines: { $update: [{ sku: "y", qty: 5 }] } },
    ],
    [
      "a row added to an array without a key",
      (row) => row.notes.push({ text: "two" }),
      { notes: { $replace: [{ text: "one" }, { text: "two" }] } },
    ],
    ["an item removed", (row) => row.tags.pop(), { tags: { $replace: ["a"] } }],
    [
      "a leaf of a nested object",
      (row) => (row.address.city = "Bodø"),
      { address: { city: "Bodø", zip: "0150" } },
    ],
    [
      "another variant of a union",
      (row) => (row.payment = { kind: "iban", iban: "NO1" }),
      { payment: { kind: "iban", iban: "NO1" } },
    ],
    ["an optional section switched off", (row) => (row.billing = undefined), { billing: null }],
  ])("%s is an edit, also on the row read after the save", (_, meanwhile, expected) => {
    const { data, sent, typed, patch } = save((row) => {
      toB(row);
      // The save sends another edit of the same value.
      row.lines[0]!.qty = 9;
      row.address.zip = "0151";
    }, meanwhile);
    const want = structuredClone(expected);
    if (want.address) (want.address as Record<string, unknown>).zip = "0151";
    expect(patch.getPatch()).toEqual(want);
    patch.rebaseOnto({ value: deepClone(sent.value) });
    expect(data).toEqual(typed);
    expect(patch.getPatch()).toEqual(want);
  });

  it("a row the save sent and the user removed meanwhile is removed by the next one", () => {
    const { patch } = save(
      (row) => row.lines.push({ sku: "z", qty: 3 }),
      (row) => row.lines.pop(),
    );
    expect(patch.getPatch()).toEqual({ lines: { $remove: [{ sku: "z" }] } });
  });

  it("revert goes back to the snapshot", async () => {
    const { form, data, sent, patch } = save(toB, (row) => (row.name = "C"));
    await form.revert();
    expect(data).toEqual(sent);
    expect(patch.isDirty.value).toBe(false);
  });

  it("remounts nothing and keeps no part of the snapshot or of the live data", () => {
    const { form, data, sent, patch } = save(toB, () => {});
    expect(form.remountKey.value).toBe(0);
    sent.value.lines[0]!.qty = 100;
    expect(patch.isDirty.value).toBe(false);
    patch.rebase(data);
    data.value.lines[0]!.qty = 100;
    const [change] = patch.changes.value;
    expect(change!.path).toBe("lines");
    expect(isReactive(change!.before)).toBe(false);
  });
});

describe("rebase(snapshot), then rebaseOnto the stored row", () => {
  const row = () => ({ name: "A", updatedAt: 1, saves: 1, version: 3 });

  it("takes what the server changed, and sends the next edit with the new version", () => {
    const { data, patch } = editing(SaveVersionedForm, row());
    data.value.name = " B ";
    const sent = deepClone(data);
    expect(patch.getPatch()).toEqual({ name: " B ", $cas: { version: 3 } });
    data.value.name = "A";
    patch.rebase(sent);
    expect(patch.getPatch()).toEqual({ name: "A", $cas: { version: 3 } });
    patch.rebaseOnto({ value: { name: "B", updatedAt: 2, saves: 2, version: 4 } });
    expect(data.value).toEqual({ name: "A", updatedAt: 2, saves: 2, version: 4 });
    expect(patch.getPatch()).toEqual({ name: "A", $cas: { version: 4 } });
  });

  it("shows the text as the server normalized it, unless it was edited since", () => {
    const { data, patch } = editing(SaveVersionedForm, row());
    data.value.name = " B ";
    patch.rebase(deepClone(data));
    patch.rebaseOnto({ value: { name: "B", updatedAt: 2, saves: 2, version: 4 } });
    expect(data.value.name).toBe("B");
    expect(patch.isDirty.value).toBe(false);
  });
});

describe("what rebase gets", () => {
  const spy = () => vi.spyOn(console, "error").mockImplementation(() => {});
  afterEach(() => vi.restoreAllMocks());

  function edited() {
    const editor = editing(SaveForm, stored());
    editor.data.value.name = "B";
    return editor;
  }

  it.each<[string, () => unknown]>([
    ["nothing", () => undefined],
    ["a DOM event", () => new MouseEvent("click")],
    ["a React event", () => ({ nativeEvent: {}, type: "click", preventDefault() {} })],
  ])("%s: the current data becomes the baseline", (_, arg) => {
    const error = spy();
    const { patch } = edited();
    (patch.rebase as (arg: unknown) => void)(arg());
    expect(patch.isDirty.value).toBe(false);
    expect(error).not.toHaveBeenCalled();
  });

  it.each<[string, unknown]>([
    ["the bare row", stored()],
    ["a bare row with a `value` of its own", { id: 1, value: { a: 1 } }],
    ["a list in the `value` of an answer", { value: [stored()] }],
    ["another object in the `value` of an answer", { value: { modifiedCount: 1 } }],
    ["a ref of a row", ref(stored())],
    ["an event without `preventDefault`", { type: "press", target: null }],
    ["a container without a value", { value: undefined }],
    ["the answer of a save", { modifiedCount: 1 }],
    ["null", null],
    ["a text", "B"],
    ["true", true],
    ["a list", [stored()]],
    ["a promise", Promise.resolve({ value: stored() })],
  ])("%s: reported, and the current data becomes the baseline", (_, arg) => {
    const error = spy();
    const { data, patch } = edited();
    (patch.rebase as (arg: unknown) => void)(arg);
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("`rebase(deepClone(formData))`"));
    expect(patch.isDirty.value).toBe(false);
    data.value.name = "A";
    expect(patch.getPatch()).toEqual({ name: "A" });
  });

  it("the bare row of a type whose only field is `value`: reported too", () => {
    const error = spy();
    const { data, patch } = editing(SaveValueForm, { value: "A" });
    data.value.value = "B";
    patch.rebase(deepClone(data.value));
    expect(error).toHaveBeenCalledTimes(1);
    expect(patch.isDirty.value).toBe(false);
    const sent = deepClone(data);
    data.value.value = "C";
    patch.rebase(sent);
    expect(error).toHaveBeenCalledTimes(1);
    expect(patch.getPatch()).toEqual({ value: "C" });
  });

  it("before the data has arrived, a snapshot is no baseline", () => {
    const { data, tracker } = track();
    tracker.start();
    tracker.handle.rebase({ value: { name: "Alice", age: 30 } });
    expect(tracker.handle.isDirty.value).toBe(false);
    data.value = { name: "Bob", age: 31 };
    expect(tracker.handle.isDirty.value).toBe(false);
  });

  it.each<[string, unknown]>([
    ["the bare row", stored()],
    ["a container without a row", { value: undefined }],
    ["a row that was not found", { value: null }],
    ["a list in a container", { value: [stored()] }],
    ["a ref of a row", ref(stored())],
    ["nothing", undefined],
  ])("rebaseOnto, %s: reported, and nothing changes", (_, arg) => {
    const error = spy();
    const { data, patch } = edited();
    const before = deepClone(data);
    const result = (patch.rebaseOnto as (arg: unknown) => unknown)(arg);
    expect(error).toHaveBeenCalledWith(expect.stringContaining("`rebaseOnto({ value: row })`"));
    expect(data).toEqual(before);
    expect(patch.getPatch()).toEqual({ name: "B" });
    expect(result).toEqual({ conflicts: [], reapplied: patch.getChanges() });
  });

  it("rebaseOnto, an empty row, or one with other keys beside it, is taken", () => {
    const error = spy();
    const { data, patch } = edited();
    patch.rebaseOnto({ value: { ...stored(), tags: ["c"] }, readAt: 1 });
    expect([data.value.name, data.value.tags]).toEqual(["B", ["c"]]);
    patch.rebaseOnto({ value: {} });
    expect(data.value).toEqual({ name: "B" });
    expect(error).not.toHaveBeenCalled();
  });

  it("rebaseOnto a form without data: no row is no mistake, and a row is taken", () => {
    const error = spy();
    const { data, tracker } = track();
    tracker.start();
    tracker.handle.rebaseOnto({ value: undefined });
    tracker.handle.rebaseOnto({ value: { name: "Bob", age: 31 } });
    expect(data.value).toEqual({ name: "Bob", age: 31 });
    expect(tracker.handle.isDirty.value).toBe(false);
    expect(error).not.toHaveBeenCalled();
  });
});

describe("rows of a related table", () => {
  const jar = { id: 1, orderId: 5, product: "Jar" };
  const lid = { id: 2, orderId: 5, product: "Lid" };
  const row = (more: object) => ({ id: 5, note: "a", version: 1, ...more }) as any;

  // WHY: a line added to an order read without its lines replaced all of them on the server.
  it("read without them: a new one is added, also onto a record that has them", () => {
    const { data, patch } = editing(RelatedOrder, row({}));
    data.value.lines = [{ product: "Pot" }];
    expect(patch.getPatch()).toEqual({
      lines: { $insert: [{ product: "Pot" }] },
      $cas: { version: 1 },
    });
    const answer = patch.rebaseOnto({ value: row({ version: 2, lines: [jar, lid] }) });
    expect(answer.conflicts).toEqual([]);
    expect(data.value.lines).toEqual([jar, lid, { product: "Pot" }]);
    expect(patch.getPatch()).toEqual({
      lines: { $insert: [{ product: "Pot" }] },
      $cas: { version: 2 },
    });
  });

  // WHY: with the new record as the baseline the rows known before went out as new ones.
  it("rebaseOnto a record read without them keeps the edits", () => {
    const { data, patch } = editing(RelatedOrder, row({ lines: [jar, lid] }));
    data.value.lines = [{ ...jar, product: "Jug" }];
    patch.rebaseOnto({ value: row({ note: "b", version: 2 }) });
    expect(data.value).toEqual(row({ note: "b", version: 2, lines: [{ ...jar, product: "Jug" }] }));
    expect(patch.getPatch()).toEqual({
      lines: { $update: [{ id: 1, product: "Jug" }], $remove: [{ id: 2 }] },
      $cas: { version: 2 },
    });
  });

  it("a saved new row takes its key from the record read again", () => {
    const { data, patch } = editing(RelatedOrder, row({ lines: [jar] }));
    data.value.lines.push({ product: "Pot" });
    const sent = deepClone(data);
    data.value.lines[1].product = "Pan"; // typed during the save
    patch.rebase(sent);
    patch.rebaseOnto({ value: row({ version: 2, lines: [jar, { ...lid, product: "Pot" }] }) });
    expect(data.value.lines).toEqual([jar, { ...lid, product: "Pan" }]);
    expect(patch.getPatch()).toEqual({
      lines: { $update: [{ id: 2, product: "Pan" }] },
      $cas: { version: 2 },
    });
  });
});
