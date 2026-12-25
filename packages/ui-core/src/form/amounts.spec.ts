import { installDynamicResolver } from "@atscript/ui-fns";
import type { FormArrayFieldDef, FormFieldDef, FormUnionFieldDef } from "@atscript/ui";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import { root, texts } from "../__tests__/form-helpers";
import { AmountOrder, AmountRow } from "../__tests__/fixtures/amounts.as";
import { computed } from "../reactivity";
import type { FieldScope } from "./context";
import { createAsFormDef } from "./create-as-form-def";
import { createForm, type FormOptions } from "./create-form";
import { createFieldData } from "./field-data";
import { createFieldModel } from "./field-model";
import { createUnionField } from "./union-field";

type Row = Record<string, unknown>;

beforeAll(() => {
  installDynamicResolver();
});

function setup(type: unknown, value: Row, options: Partial<FormOptions<{ value: Row }>> = {}) {
  const { def } = createAsFormDef(type as TAtscriptAnnotatedType, undefined, { mode: "edit" });
  const data = reactive({ value }) as { value: Row };
  const change = vi.fn();
  const form = createForm<{ value: Row }>(
    {
      def: () => def,
      formData: () => data,
      emits: { change: (_type, path, v) => change(path, v) },
      ...options,
    },
    { texts },
  );
  form.start();
  const model = (field: FormFieldDef, position: FieldScope = root) => {
    const made = createFieldModel(
      form.handle,
      position,
      { field },
      { id: field.path, level: 0, locale: () => "en-US", texts },
    );
    made.start();
    return made;
  };
  const field = (path: string) => model(def.fields.find((f) => f.path === path)!);
  return { def, data, form, change, model, field };
}
const at = (path: string): FieldScope => ({ path: computed(() => path) });

describe("the input of an amount", () => {
  it("shows and takes the main unit; the data holds the stored number", () => {
    const { data, field } = setup(AmountRow, { currency: "EUR", total: 1999, paid: "5" });
    const total = field("total");
    expect(total.fixed.model.value).toBe("19.99");
    expect(total.shown.value).toMatchObject({
      currencyCode: "EUR",
      prefix: "€",
      scale: 2,
      readonly: false,
      hint: "With tax",
    });
    expect(total.fixed.type).toBe("decimal");

    total.fixed.model.value = "-0.05";
    expect(data.value.total).toBe(-5);
    // cut and not rounded
    total.fixed.model.value = "19.999";
    expect(data.value.total).toBe(1999);
    // a component of the app's own that writes numbers
    total.fixed.model.value = 12.5;
    expect(data.value.total).toBe(1250);

    const paid = field("paid");
    paid.fixed.model.value = "90071992547409.93";
    expect(data.value.paid).toBe("9007199254740993");
    expect(paid.fixed.model.value).toBe("90071992547409.93");
  });

  it("empty is empty, never 0.00", () => {
    const { data, field } = setup(AmountRow, { currency: "EUR", total: 1999 });
    const total = field("total");
    total.fixed.model.value = null;
    expect(data.value.total).toBeNull();
    expect(total.fixed.model.value).toBeNull();
  });

  it("reports the stored number, and the same amount typed again is no change", () => {
    const { form, change, field } = setup(
      AmountRow,
      { id: 1, currency: "EUR", total: 1999, version: 2 },
      { trackChanges: () => true },
    );
    const total = field("total");
    total.fixed.model.value = "19.990";
    total.fixed.onBlur();
    expect(change).not.toHaveBeenCalled();
    expect(form.patch!.isDirty.value).toBe(false);

    total.fixed.model.value = "20";
    total.fixed.onBlur();
    expect(change).toHaveBeenCalledWith("total", 2000);
    expect(form.patch!.getPatch()).toEqual({
      total: 2000,
      currency: "EUR",
      $cas: { version: 2 },
    });
  });

  it("as text it is the main unit, for a component of the app's own too", () => {
    const { form, field, def } = setup(AmountRow, { currency: "EUR", total: 1999 });
    expect(field("total").fixed.displayText()).toBe("19.99");
    const { displayText } = createFieldData(form.handle, root);
    expect(
      displayText(
        def.fields.find((f) => f.path === "total")!,
        2050,
      ),
    ).toBe("20.50");
  });
});

describe("without the digits of a currency", () => {
  // WHY: a typed 20 would be stored as 20 cents, or 20 yen: nobody knows.
  it("the amount is locked, shows as it is stored, and says what to do", async () => {
    const { data, field } = setup(AmountRow, { total: 1999 });
    const total = field("total");
    expect(total.fixed.model.value).toBe(1999);
    expect(total.shown.value).toMatchObject({
      readonly: true,
      required: true,
      scale: 0,
      hint: "Choose a currency first",
    });
    expect(total.shown.value.currencyCode).toBeUndefined();
    expect(total.shown.value.prefix).toBeUndefined();
    expect(total.ariaDescribedBy.value).toBe("total-err");
    total.fixed.model.value = "20";
    expect(data.value.total).toBe(1999);

    data.value.currency = "KWD";
    await nextTick();
    expect(total.fixed.model.value).toBe("1.999");
    expect(total.shown.value).toMatchObject({ readonly: false, hint: "With tax", scale: 3 });

    data.value.currency = "BTC";
    await nextTick();
    expect(total.shown.value).toMatchObject({
      readonly: true,
      hint: "The currency BTC is not known here",
    });
    expect(data.value.total).toBe(1999);
  });
});

describe("another currency", () => {
  // The decision of 2026-12-25: the user typed an amount, so the amount stays.
  it("leaves the amount and changes the number, cut where it has fewer digits", async () => {
    const { data, field } = setup(AmountRow, { currency: "JPY", total: 1999, paid: "1999" });
    const total = field("total");
    data.value.currency = "EUR";
    await nextTick();
    expect(data.value).toMatchObject({ total: 199900, paid: "199900" });
    expect(total.fixed.model.value).toBe("1999.00");

    total.fixed.model.value = "19.99";
    await nextTick();
    data.value.currency = "JPY";
    await nextTick();
    expect(data.value.total).toBe(19);
    expect(total.fixed.model.value).toBe("19");
  });

  // WHY: only the inputs on the page followed; one in a closed section became ¥1,999.
  it("does so for amounts that are not on the page, in rows and nested objects", async () => {
    const { data } = setup(AmountOrder, {
      currency: "EUR",
      shares: [100, 250],
      shipping: { currency: "EUR", cost: 500 },
      lines: [
        { currency: "EUR", amount: 1000 },
        { currency: "EUR", amount: 2000 },
      ],
      tip: 100,
    });
    data.value.currency = "JPY";
    (data.value.lines as Row[])[1]!.currency = "JPY";
    await nextTick();
    expect(data.value).toMatchObject({
      shares: [1, 2],
      shipping: { currency: "EUR", cost: 500 },
      lines: [{ amount: 1000 }, { amount: 20 }],
      tip: 100,
    });
  });

  it("compares with the last currency when there was none in between", async () => {
    const { data } = setup(AmountRow, { currency: "EUR", total: 1900 });
    data.value.currency = undefined;
    await nextTick();
    expect(data.value.total).toBe(1900);
    data.value.currency = "JPY";
    await nextTick();
    expect(data.value.total).toBe(19);
  });

  // WHY: a record that is loaded with the same number in another currency became another amount.
  it("a loaded record, a row and an amount that come with their currency are as stored", async () => {
    const { data } = setup(AmountOrder, {
      currency: "EUR",
      total: 1999,
      lines: [{ currency: "EUR", amount: 1999 }],
      tip: null,
    });
    data.value = { currency: "JPY", total: 1999, lines: [{ currency: "JPY", amount: 1999 }] };
    await nextTick();
    expect(data.value).toMatchObject({ total: 1999, lines: [{ amount: 1999 }] });

    Object.assign(data.value, { currency: "KWD", total: 5000 });
    (data.value.lines as Row[]).unshift({ currency: "EUR", amount: 7 });
    await nextTick();
    expect(data.value).toMatchObject({ total: 5000, lines: [{ amount: 7 }, { amount: 1999 }] });
  });

  it("a read-only amount follows its number", async () => {
    const { data, field } = setup(AmountOrder, {
      currency: "EUR",
      total: 1999,
      closed: true,
      lines: [],
      tip: null,
    });
    const total = field("total");
    data.value.currency = "JPY";
    await nextTick();
    expect(data.value.total).toBe(1999);
    expect(total.fixed.model.value).toBe("1999");
  });

  // WHY: an app that saves on every change sent the new currency with the old number.
  it("the app hears of the new amounts with the currency, which are in the data by then", () => {
    const seen: unknown[] = [];
    const { form, data, field } = setup(
      AmountRow,
      { id: 1, currency: "EUR", total: 1999, version: 1 },
      {
        trackChanges: () => true,
        emits: {
          change: (_type, path, value, row) => seen.push([path, value, (row as Row).total]),
        },
      },
    );
    const currency = field("currency");
    currency.fixed.model.value = "JPY";
    currency.fixed.onBlur();
    expect(seen).toEqual([
      ["currency", "JPY", 19],
      ["total", 19, 19],
    ]);
    expect(form.patch!.getPatch()).toEqual({ currency: "JPY", total: 19, $cas: { version: 1 } });
    expect(data.value.total).toBe(19);
  });

  it("a revert brings the loaded amount back", async () => {
    const { form, data } = setup(
      AmountRow,
      { id: 1, currency: "EUR", total: 1999, version: 1 },
      { trackChanges: () => true },
    );
    data.value.currency = "JPY";
    await nextTick();
    await form.revert();
    await nextTick();
    expect(data.value).toMatchObject({ currency: "EUR", total: 1999 });
  });
});

describe("lists, rules and functions", () => {
  it("the items of a list, with the currency next to the list", () => {
    const { data, def, model } = setup(AmountOrder, {
      currency: "EUR",
      shares: [100, 250],
      lines: [],
      tip: 5,
    });
    const shares = def.fields.find((f) => f.path === "shares") as FormArrayFieldDef;
    const second = model(shares.itemField, at("shares.1"));
    expect(second.fixed.model.value).toBe("2.50");
    expect(second.fixed.displayText()).toBe("2.50");
    expect(second.shown.value).toMatchObject({ currencyCode: "EUR", prefix: "€", scale: 2 });
    second.fixed.model.value = "3";
    expect(data.value.shares).toEqual([100, 300]);
  });

  // WHY: the input of `number.int | null` is the one of the union: 5 cents were shown as €5.00.
  it("a nullable one: its input is that of the union, whose variants hold the stored value", () => {
    const { data, def, model, form } = setup(AmountOrder, { lines: [], tip: 5 });
    const tip = def.fields.find((f) => f.path === "tip") as FormUnionFieldDef;
    const { fixed, shown } = model(tip);
    expect(fixed.model.value).toBe("0.05");
    expect(shown.value).toMatchObject({ currencyCode: "EUR", prefix: "€", scale: 2 });
    fixed.model.value = "19.99";
    expect(data.value.tip).toBe(1999);
    expect(fixed.displayText()).toBe("19.99");
    fixed.model.value = null;
    expect(data.value.tip).toBeNull();

    // a switch to `null` and back has the stored number again
    fixed.model.value = "0.05";
    const { changeVariant, localUnionIndex } = createUnionField(form.handle, at("tip"), {
      field: tip,
      model: fixed.model,
    });
    expect(localUnionIndex.value).toBe(0);
    changeVariant(1);
    expect(data.value.tip).toBeNull();
    changeVariant(0);
    expect(data.value.tip).toBe(5);
    fixed.model.value = "5";
    expect(data.value.tip).toBe(500);
    expect(fixed.model.value).toBe("5.00");
  });

  it("functions of the model read the stored number; errors say the main unit", async () => {
    const { data, form, def, model, field } = setup(AmountOrder, {
      currency: "EUR",
      total: 1999,
      lines: [{ currency: "EUR", amount: 1999 }],
      tip: null,
    });
    const twice = field("twice");
    expect(data.value.twice).toBe(3998);
    expect(twice.fixed.model.value).toBe("39.98");

    const lines = def.fields.find((f) => f.path === "lines") as FormArrayFieldDef;
    const amount = (lines.itemField as any).objectDef.fields[1] as FormFieldDef;
    const input = model(amount, at("lines.0"));
    expect(input.fixed.model.value).toBe("19.99");
    expect(form.onSubmit()).toMatchObject({
      errors: [{ path: "lines.0.amount", message: "In steps of 5 cents, not 1999" }],
    });
  });

  it("a limit in the field and in a submit", async () => {
    const { form, field } = setup(AmountRow, { id: 1, currency: "EUR", total: 5, version: 1 });
    const total = field("total");
    expect(form.onSubmit()).toMatchObject({
      errors: [{ path: "total", message: "Expected minimum €0.10, got €0.05" }],
    });
    expect(total.error.value).toBe("Expected minimum €0.10, got €0.05");
    total.fixed.model.value = "0.03";
    await nextTick();
    expect(total.error.value).toBe("Expected minimum €0.10, got €0.03");
    total.fixed.model.value = "999999999999999999";
    expect(total.error.value).toBe("This amount is too large");
  });
});
