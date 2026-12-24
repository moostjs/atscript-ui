import { describe, expect, it } from "vitest";
import {
  AsForm,
  createAsFormDef,
  useAsDecimalInput,
  useAsNumberInput,
  type AsComponentProps,
} from "../index";
import { NumbersForm } from "./fixtures/forms.as";
import { renderForm, types } from "./form-helpers";
import { control, input, press, render, settle } from "./helpers";

// WHY: a number input without a `step` counts in ones, so the browser refused to submit a 12.5.
it("a number takes any decimals, an integer whole steps", async () => {
  const { container } = await renderForm(NumbersForm, { rate: 12.5, count: 1, maybeCount: 1 });
  const step = (label: string) => control(container, label).getAttribute("step");
  expect([step("Rate"), step("Count"), step("Count or nothing")]).toEqual(["any", null, null]);
});

describe("a minus typed over a selected amount", () => {
  // WHY: it flipped the sign and dropped the selection, so the digits went behind the old ones.
  it("starts a new negative one", async () => {
    const { container, data } = await renderForm(NumbersForm, { amount: "1234.56" });
    const integer = container.querySelector<HTMLInputElement>(".as-decimal-integer")!;
    integer.focus();
    integer.setSelectionRange(0, integer.value.length);
    expect(press(integer, "-").defaultPrevented).toBe(true);
    await settle();
    // The digits stay selected: the next key replaces them.
    const { selectionStart: start, selectionEnd: end, value } = integer;
    expect([value.slice(0, start!), end]).toEqual(["-", value.length]);
    input(integer, `${value.slice(0, start!)}5`, { data: "5" });
    await settle();
    expect(data.amount).toBe("-5.56");
  });
});

// WHY: there was no hook for a decimal in one input, and the one for a number wrote a number into
// it, which the form then refused.
describe("a decimal in one input of the app", () => {
  function Decimal(props: AsComponentProps) {
    return <input {...useAsDecimalInput(props).inputProps} aria-label="amount" />;
  }
  function Number(props: AsComponentProps) {
    return <input {...useAsNumberInput(props).inputProps} aria-label="amount" />;
  }
  it.each([
    ["useAsDecimalInput", Decimal],
    ["useAsNumberInput", Number],
  ])("%s writes the text the field keeps", async (_, component) => {
    const { def, formData } = createAsFormDef(NumbersForm, { data: { rate: 1, count: 1 } });
    const { container } = await render(
      <AsForm def={def} formData={formData} types={{ ...types, decimal: component }} />,
    );
    const element = container.querySelector<HTMLInputElement>("[aria-label=amount]")!;
    const amount = () => (formData.value as { amount: unknown }).amount;
    element.focus();
    for (const text of ["1", "12", "12.", "12.5"]) {
      input(element, text);
      await settle();
      expect(element.value).toBe(text);
    }
    expect(amount()).toBe("12.50");
    press(element, "ArrowUp");
    expect(amount()).toBe("13.50");
    input(element, "1234567890123456789.12");
    await settle();
    element.blur();
    await settle();
    expect(amount()).toBe("1234567890123456789.12");
    expect(element.value).toBe("1,234,567,890,123,456,789.12");
  });
});
