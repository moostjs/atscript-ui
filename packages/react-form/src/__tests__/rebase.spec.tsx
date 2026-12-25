import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { reactive } from "@atscript/ui-core/reactivity";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AsForm, createAsFormDef, useAsForm, type AsFormHandle } from "../index";
import { AnyContact } from "./fixtures/errors-without-field.as";
import { NamesForm, TwoFieldsForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { render, settle } from "./helpers";

afterEach(() => vi.restoreAllMocks());

async function tracked(type: TAtscriptAnnotatedType, value: unknown) {
  const { def, formData } = createAsFormDef(type);
  (formData as { value: unknown }).value = value;
  const live = reactive(formData) as { value: any };
  let form!: AsFormHandle<any>;
  function Page({ onForm }: { onForm: (own: AsFormHandle<any>) => void }) {
    const own = useAsForm<any>({ def, formData: live, trackChanges: true });
    onForm(own);
    return <AsForm form={own} types={types} />;
  }
  await render(<Page onForm={(own) => void (form = own)} />);
  return {
    form,
    edit: async (change: (container: { value: any }) => void) => {
      change(live);
      await settle();
    },
  };
}

// The record itself goes in and comes out, also one that is no object.
describe.each([
  {
    name: "an object",
    type: TwoFieldsForm,
    loaded: { first: "a", second: "b" },
    sent: { first: "A", second: "b" },
    typed: { first: "AA", second: "b" },
    row: { first: "A", second: "server" },
    merged: { first: "AA", second: "server" },
  },
  {
    name: "an array",
    type: NamesForm,
    loaded: ["a"],
    sent: ["a", "b"],
    typed: ["a", "b", "c"],
    row: ["a", "b"],
    merged: ["a", "b", "c"],
  },
  {
    name: "a union",
    type: AnyContact,
    loaded: { email: "a" },
    sent: { phone: "1" },
    typed: { phone: "12" },
    row: { phone: "1" },
    merged: { phone: "12" },
  },
])("a record that is $name", ({ type, loaded, sent, typed, row, merged }) => {
  it("is saved while the user types on", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { form, edit } = await tracked(type, structuredClone(loaded));
    expect(form.getState().data).toEqual(loaded);
    await edit((live) => (live.value = structuredClone(sent)));
    const copy = form.getState().data;
    expect(copy).toEqual(sent);
    await edit((live) => (live.value = structuredClone(typed)));
    expect(copy).toEqual(sent);
    form.rebase(copy);
    expect([form.getState().data, form.getState().isDirty]).toEqual([typed, true]);
    form.rebaseOnto(row);
    await settle();
    expect([form.getState().data, form.getState().isDirty]).toEqual([merged, true]);
    form.rebase();
    expect(form.getState().isDirty).toBe(false);
    form.rebaseOnto(loaded);
    expect([form.getState().data, form.getState().isDirty]).toEqual([loaded, false]);
    expect(log).not.toHaveBeenCalled();
  });
});

describe("rebase and rebaseOnto", () => {
  // WHY: `.then(form.rebase)` passes the answer on, often `undefined`, and typed text counted as saved.
  it.each([
    ["the answer of a save", { ok: true }],
    ["no answer", undefined],
    ["the container", { value: { first: "A", second: "b" } }],
  ])("say so when they get %s", async (_name, given) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { form, edit } = await tracked(TwoFieldsForm, { first: "a", second: "b" });
    await edit((live) => (live.value.first = "A"));
    expect(form.rebaseOnto(given as never).reapplied).toHaveLength(1);
    expect(form.getState()).toMatchObject({ data: { first: "A", second: "b" }, isDirty: true });
    form.rebase(given as never);
    expect(form.getState().isDirty).toBe(false);
    expect(log.mock.calls.map(([message]) => String(message).split(" got ")[0])).toEqual([
      "[atscript-ui] rebaseOnto()",
      "[atscript-ui] rebase()",
    ]);
  });

  it("leaves an event alone, as a click handler", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { form, edit } = await tracked(TwoFieldsForm, { first: "a", second: "b" });
    await edit((live) => (live.value.first = "A"));
    (form.rebase as (event: unknown) => void)(new Event("click"));
    expect(form.getState().isDirty).toBe(false);
    expect(log).not.toHaveBeenCalled();
  });
});
