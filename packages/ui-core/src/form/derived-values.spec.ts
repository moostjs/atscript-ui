import { deepClone } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { beforeAll, describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { fieldOf, root, texts } from "../__tests__/form-helpers";
import { InvoiceForm, PlainInvoiceForm } from "../__tests__/fixtures/invoice-form.as";
import { createAsFormDef } from "./create-as-form-def";
import { createForm } from "./create-form";
import { createFieldModel } from "./field-model";

beforeAll(() => installDynamicResolver());

type Row = Record<string, unknown>;

/** A form of an invoice, not started, and its field at a path of the form's own object. */
function invoice(value: Row, trackChanges = false) {
  const { def, formData } = createAsFormDef(InvoiceForm);
  const data = formData as unknown as { value: Row };
  data.value = { price: 3, quantity: 4, lines: [], payment: { card: "1", fee: "" }, ...value };
  const form = createForm<{ value: Row }>(
    { def: () => def, formData: () => data, trackChanges: () => trackChanges },
    { texts },
  );
  const field = (path: string) =>
    createFieldModel(
      form.handle,
      root,
      { field: fieldOf(def, path) },
      { id: path, level: 0, locale: () => undefined, texts },
    );
  const shown = () => (form.handle.shownData!.value as { value: Row }).value;
  return { form, data, field, shown };
}

describe("computed fields before the form starts", () => {
  it("show what they will write, a chain and the texts that read it too; the data stays", () => {
    const { form, data, field } = invoice({});
    const before = deepClone(data);
    expect(field("total").fixed.model.value).toBe("12 EUR");
    expect(field("sum").fixed.model.value).toBe(12);
    expect(field("note").shown.value.value).toBe("You pay 12 EUR");
    expect(form.submitText.value).toBe("Pay 12 EUR");
    expect(data).toEqual(before);
  });

  it("only while they are read-only, which may be computed as well", () => {
    expect(invoice({ discount: "5%" }).field("discount").fixed.model.value).toBe("none below 100");
    const { field, shown } = invoice({ discount: "5%", price: 50 });
    expect(field("discount").fixed.model.value).toBe("5%");
    expect(shown().discount).toBe("5%");
  });

  it("in rows, a set optional object and the variant held", () => {
    const { shown } = invoice({
      lines: [{ product: "a" }, { product: "b" }],
      delivery: {},
      payment: { cash: 20, change: "" },
    });
    expect(shown()).toMatchObject({
      lines: [
        { product: "a", code: "lines.0.code of 12" },
        { product: "b", code: "lines.1.code of 12" },
      ],
      delivery: { parcel: "parcel of 4" },
      payment: { cash: 20, change: "change for 12" },
    });
    expect(shown().payment).not.toHaveProperty("fee");
    expect(invoice({}).shown()).not.toHaveProperty("delivery");
  });

  it("follow the data until the form starts; then it is the data itself", async () => {
    const { form, data, field, shown } = invoice({});
    const sum = field("sum");
    expect(shown().sum).toBe(12);
    data.value.quantity = 5;
    expect(shown().sum).toBe(15);
    form.start();
    expect(form.handle.shownData!.value).toBe(form.handle.data.value);
    // Another field may start later: its own value is there at once.
    expect(sum.fixed.model.value).toBe(15);
    sum.start();
    expect(data.value.sum).toBe(15);
    data.value.sum = 1;
    expect(sum.fixed.model.value).toBe(1);
    data.value.quantity = 6;
    await nextTick();
    expect(sum.fixed.model.value).toBe(18);
  });

  it("are an edit of the loaded data once they have started, and no sooner", () => {
    const { form, field } = invoice({}, true);
    const sum = field("sum");
    expect(form.patch!.isDirty.value).toBe(false);
    form.start();
    expect(form.patch!.isDirty.value).toBe(false);
    sum.start();
    expect(form.patch!.changes.value.map((change) => change.path)).toEqual(["sum"]);
  });

  // WHY: a record without the computed values counted as edited, so the next one was compared with
  // it, and a save sent the version of the one before.
  it("are no edit of the user's: another record is loaded as in a form without edits", () => {
    const row = { price: 3, quantity: 4, lines: [], payment: { card: "1", fee: "" } };
    const { form, data, field } = invoice(row, true);
    form.start();
    field("sum").start();
    field("total").start();
    expect(form.patch!.isDirty.value).toBe(true);
    data.value = { ...row, price: 5 };
    expect(form.patch!.isDirty.value).toBe(false);
    // An edit is one.
    data.value.quantity = 7;
    data.value = { ...row, price: 6 };
    expect(form.patch!.changes.value.map((change) => change.path)).toEqual(["price"]);
  });

  it("a form without any shows its data itself", () => {
    const { def, formData } = createAsFormDef(PlainInvoiceForm);
    const form = createForm({ def: () => def, formData: () => formData }, { texts });
    expect(form.handle.shownData!.value).toBe(form.handle.data.value);
  });
});
