import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { describe, expect, it, vi } from "vitest";
import {
  AsForm,
  createAsFormDef,
  useAsDecimalInput,
  useAsForm,
  type AsComponentProps,
  type AsFormHandle,
} from "../index";
import { AmountForm } from "./fixtures/amounts.as";
import { renderForm, submit, types } from "./form-helpers";
import { field, input, render, settle } from "./helpers";

// Amounts stored in the smallest unit: the inputs show and take the main unit, the data
// (submit, patch) has the stored number.

async function form(value: Record<string, unknown> = {}, options = {}) {
  const page = await renderForm(
    AmountForm as unknown as TAtscriptAnnotatedType,
    { tip: null, lines: [], ...value },
    options,
  );
  const inputs = (label: string) => [
    ...field(page.container, label).querySelectorAll<HTMLInputElement>("input"),
  ];
  return {
    ...page,
    inputs,
    field: (label: string) => field(page.container, label),
    shown: (label: string) => inputs(label).map((i) => i.value),
    async put(label: string, text: string) {
      const element = inputs(label)[0]!;
      element.focus();
      await settle();
      input(element, text, { data: text });
      await settle();
      // the separator took the focus on to the decimals
      (document.activeElement as HTMLElement).blur();
      await settle();
    },
    async currency(code: string | undefined) {
      page.data.currency = code;
      await settle();
    },
  };
}

describe("an amount in the smallest unit", () => {
  it.each([
    ["19.99", 1999, ["19", "99"]],
    ["1,234.50", 123450, ["1,234", "50"]],
    ["1,234.50 €", 123450, ["1,234", "50"]],
    ["-0.05", -5, ["-0", "05"]],
    // cut, not rounded
    ["19.999", 1999, ["19", "99"]],
  ])("%s", async (text, stored, shown) => {
    const f = await form({ currency: "EUR", total: 5 });
    await f.put("Total", text);
    expect(f.data.total).toBe(stored);
    expect(f.shown("Total")).toEqual(shown);
  });

  it("a `long` stays exact", async () => {
    const f = await form({ currency: "EUR", paid: "9007199254740993" });
    expect(f.shown("Paid")).toEqual(["90,071,992,547,409", "93"]);
    await f.put("Paid", "123456789012345678.91");
    expect(f.data.paid).toBe("12345678901234567891");
  });

  it("the currency, the digits and the keyboard are those of an amount", async () => {
    const f = await form({ currency: "EUR", total: 1999, fee: 250, balance: 100000 });
    expect(f.field("Total").querySelector(".as-prefix")!.textContent).toBe("€");
    expect(f.inputs("Total")[0]!.inputMode).toBe("decimal");
    expect(f.inputs("Fee")[0]!.inputMode).toBe("text");
    expect(f.shown("Balance")).toEqual(["1,000", "00"]);
    expect(f.inputs("Balance")[0]!.readOnly).toBe(true);
    await f.currency("KWD");
    expect(f.shown("Total")).toEqual(["19", "990"]);
    expect(f.data.total).toBe(19990);
    // no digits, no second half
    await f.currency("JPY");
    expect(f.shown("Total")).toEqual(["19"]);
    expect(f.data.total).toBe(19);
  });

  it("empty is empty", async () => {
    const f = await form({ currency: "EUR", total: 1999, tip: 5 });
    expect(f.shown("Tip")).toEqual(["0", "05"]);
    for (const half of f.inputs("Total").reverse()) {
      input(half, "");
      await settle();
    }
    expect(f.data.total).toBeUndefined();
    expect(f.shown("Total")).toEqual(["", ""]);
  });

  it("another currency in a row leaves the amount of the row", async () => {
    const f = await form({
      lines: [
        { currency: "JPY", amount: 1999 },
        { currency: "EUR", amount: 1999 },
      ],
    });
    f.data.lines[0].currency = "EUR";
    await settle();
    expect(f.data.lines).toEqual([
      { currency: "EUR", amount: 199900 },
      { currency: "EUR", amount: 1999 },
    ]);
  });

  it("without a currency it is locked and says what to do", async () => {
    const f = await form({ total: 1999 });
    const integer = () => f.inputs("Total")[0]!;
    expect(integer().readOnly).toBe(true);
    expect(f.shown("Total")).toEqual(["1,999"]);
    expect(f.field("Total").textContent).toContain("Choose a currency first");
    expect(f.field("Total").querySelector(".as-prefix")).toBeNull();
    // the hint is what a screen reader reads with the input
    const described = integer().getAttribute("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent).join(" ")).toContain(
      "Choose a currency first",
    );
    await f.currency("EUR");
    expect(integer().readOnly).toBe(false);
    expect(f.shown("Total")).toEqual(["19", "99"]);
    expect(f.field("Total").textContent).toContain("With tax");
    await f.currency("ZZZ");
    expect(f.field("Total").textContent).toContain("The currency ZZZ is not known here");
  });

  it("is refused in the words of the input and submitted as it is stored", async () => {
    const onSubmit = vi.fn();
    const f = await form({ currency: "EUR", total: 5 }, { onSubmit });
    await submit(f.form);
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(f.field("Total").textContent).toContain("Expected minimum €0.10, got €0.05");
    await f.put("Total", "19.99");
    await submit(f.form);
    await settle();
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({ currency: "EUR", total: 1999 });
  });

  it("a component of the app's own reads and writes the main unit", async () => {
    function Own(props: AsComponentProps) {
      return <input {...useAsDecimalInput(props).inputProps} aria-label={props.label} />;
    }
    const f = await form({ currency: "EUR", total: 1999 }, { types: { ...types, decimal: Own } });
    const own = f.container.querySelector<HTMLInputElement>("[aria-label=Total]")!;
    expect(own.value).toBe("19.99");
    own.focus();
    input(own, "20.5");
    await settle();
    expect(f.data.total).toBe(2050);
  });

  it("a changed amount is saved with its currency, and is the only change", async () => {
    const { def, formData } = createAsFormDef(AmountForm, undefined, { mode: "edit" });
    const stored = { tip: null, lines: [], currency: "EUR", total: 1999, price: "1.50" };
    Object.assign(formData.value as object, stored);
    let handle!: AsFormHandle<any>;
    function Page({ onForm }: { onForm: (own: AsFormHandle<any>) => void }) {
      const own = useAsForm<any>({ def, formData: formData as any, trackChanges: true });
      onForm(own);
      return <AsForm form={own} types={types} />;
    }
    const { container } = await render(<Page onForm={(own) => void (handle = own)} />);
    expect(handle.getPatch()).toEqual({});
    input(field(container, "Total").querySelector("input")!, "25.00", { data: "25.00" });
    await settle();
    expect(handle.getPatch()).toEqual({ total: 2500, currency: "EUR" });
    expect(handle.getChanges().map((change) => change.path)).toEqual(["total"]);
    input(field(container, "Total").querySelector("input")!, "19.99", { data: "19.99" });
    input(field(container, "Price").querySelector("input")!, "25.00", { data: "25.00" });
    await settle();
    expect(handle.getPatch()).toEqual({ price: "25.00", currency: "EUR" });
  });
});
