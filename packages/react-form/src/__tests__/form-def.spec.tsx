import type { CreateFormDefOptions, FormDef } from "@atscript/ui";
import { expect, it } from "vitest";
import { AsForm, useAsForm, useAsFormDef, type AsFormHandle } from "../index";
import { GreedyForm, TicketForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { control, render, settle, type } from "./helpers";

type Ticket = { id?: string; title: string; note?: string; total?: number; version?: number };

function Page({
  row,
  onForm,
  ...options
}: CreateFormDefOptions & {
  row?: Ticket;
  onForm?: (form: AsFormHandle, def: FormDef) => void;
}) {
  const { def, formData } = useAsFormDef(TicketForm, { value: row as never, ...options });
  const form = useAsForm({ def, formData, trackChanges: true });
  onForm?.(form as AsFormHandle, def);
  return <AsForm form={form} types={types} />;
}

const ROW: Ticket = { id: "7", title: "A", note: "Call", version: 3 };

// WHY: the form stayed the one of a new record, and an emptied text was left out of the save.
it("a form whose record came later is an edit form, and sends an emptied text", async () => {
  let form!: AsFormHandle;
  const page = (row?: Ticket) => (
    <Page row={row} mode={row ? "edit" : "create"} onForm={(handle) => void (form = handle)} />
  );
  const { container, rerender } = await render(page());
  const title = control(container, "Title");
  await rerender(page(ROW));
  expect(control(container, "Title")).toBe(title);
  expect(title.value).toBe("A");
  await type(control(container, "Note"), "");
  expect(form.getPatch()).toEqual({ note: "", $cas: { version: 3 } });
});

it("follows `metaFields` and `versionColumn`, and keeps what was typed", async () => {
  const defs: FormDef[] = [];
  const page = (options: CreateFormDefOptions) => (
    <Page row={ROW} mode="edit" {...options} onForm={(_, def) => void defs.push(def)} />
  );
  const { container, rerender } = await render(page({}));
  await type(control(container, "Title"), "Typed");
  await rerender(page({ metaFields: { total: { readOnly: true } } }));
  expect(control(container, "Title").value).toBe("Typed");
  expect(control(container, "Total").readOnly).toBe(true);
  // The same content is no change.
  const made = defs.at(-1);
  await rerender(page({ metaFields: { total: { readOnly: true } } }));
  expect(defs.at(-1)).toBe(made);
  await rerender(page({ versionColumn: false }));
  await settle();
  expect(defs.at(-1)!.fields.map((field) => field.path)).toContain("version");
  expect(control(container, "Title").value).toBe("Typed");
});

// WHY: the defaults of a new form were made and thrown away, and one that throws took the page.
it("given a record, makes no defaults", async () => {
  function Greedy() {
    const { def, formData } = useAsFormDef(GreedyForm, { value: { city: "Rome" } });
    return <AsForm def={def} formData={formData} types={types} />;
  }
  const { container } = await render(<Greedy />);
  expect(control(container, "City").value).toBe("Rome");
});
