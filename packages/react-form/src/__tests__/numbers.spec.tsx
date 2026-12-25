import { describe, expect, it } from "vitest";
import {
  AsForm,
  createAsFormDef,
  useAsDecimalInput,
  useAsNumberInput,
  type AsComponentProps,
} from "../index";
import { ExactNumbersForm, NumbersForm } from "./fixtures/forms.as";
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

// WHY: the decimal half dropped it: `-5` typed there on an empty price gave 0.50.
it("a minus typed into the decimals is that of the amount", async () => {
  const { container, data } = await renderForm(NumbersForm, { amount: "1234.56" });
  const decimals = container.querySelector<HTMLInputElement>(".as-decimal-decimal")!;
  decimals.focus();
  expect(press(decimals, "-").defaultPrevented).toBe(true);
  await settle();
  expect(data.amount).toBe("-1234.56");
  press(decimals, "5");
  await settle();
  expect(data.amount).toBe("-1234.50");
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

// WHY: without a prefix or a suffix the browser's number input wrote a number into a decimal,
// rounded, which the form then refused.
describe("an exact number in the plain input of `number`", () => {
  const big = "9007199254740993";
  const type = async (element: HTMLInputElement, text: string) => {
    element.focus();
    input(element, text);
    await settle();
  };

  it("keeps every digit of a decimal and a long, nothing when it is emptied", async () => {
    const { container, data } = await renderForm(ExactNumbersForm);
    for (const [label, key, typed, kept] of [
      ["Price", "price", `${big}.01`, `${big}.01`],
      ["Sequence", "seq", big, big],
      ["Price or nothing", "maybe", "7.5", "7.50"],
    ] as const) {
      const element = control(container, label);
      expect([element.type, element.inputMode, element.className]).toEqual([
        "text",
        "decimal",
        "as-exact-number",
      ]);
      await type(element, typed);
      expect(data[key]).toBe(kept);
      await type(element, "");
      expect(data[key] ?? null).toBeNull();
    }
    expect(control(container, "Price").placeholder).toBe("0.00");
  });

  it("in a list and in a union too", async () => {
    const { container, data } = await renderForm(ExactNumbersForm, {
      prices: ["1.00"],
      either: "2.00",
    });
    const inputs = [...container.querySelectorAll<HTMLInputElement>("input.as-exact-number")];
    const at = (value: string) => inputs.find((element) => element.value === value)!;
    const [item, member] = [at("1.00"), at("2.00")];
    await type(item, `${big}.01`);
    await type(member, `${big}.01`);
    expect([data.prices[0], data.either]).toEqual([`${big}.01`, `${big}.01`]);
  });

  it("a field that stores a number keeps the browser's number input", async () => {
    const { container, data } = await renderForm(ExactNumbersForm);
    for (const [label, key] of [
      ["Plain number", "plain"],
      ["Number or nothing", "count"],
    ] as const) {
      const element = control(container, label);
      expect([element.type, element.step]).toEqual(["number", "any"]);
      await type(element, "7.5");
      expect(data[key]).toBe(7.5);
    }
  });

  it("the focus selects it, the arrow keys step it, the locale writes it without focus", async () => {
    const { container, data } = await renderForm(ExactNumbersForm, { price: `${big}.01` });
    const element = control(container, "Price");
    expect(element.value).toBe("9,007,199,254,740,993.01");
    element.focus();
    expect([element.value, element.selectionStart, element.selectionEnd]).toEqual([
      `${big}.01`,
      0,
      19,
    ]);
    press(element, "ArrowUp");
    await settle();
    expect(data.price).toBe("9007199254740994.01");
  });

  it("shows its error", async () => {
    const { container } = await renderForm(
      ExactNumbersForm,
      { price: "12.50" },
      { errors: { price: "Too much" } },
    );
    expect(control(container, "Price").getAttribute("aria-invalid")).toBe("true");
  });

  it("read-only and disabled: the value, or its words, and no key changes it", async () => {
    const { container, data } = await renderForm(ExactNumbersForm, {
      kept: "1234.50",
      named: "7.00",
      name: "Seven",
      off: "2.00",
    });
    const state = (label: string) => {
      const { value, readOnly, disabled } = control(container, label);
      return [value, readOnly, disabled];
    };
    expect(state("Kept")).toEqual(["1,234.50", true, false]);
    expect(state("Off")).toEqual(["2.00", false, true]);
    const [words] = state("Named");
    expect(words).toContain("Seven");
    control(container, "Named").focus();
    await settle();
    expect(state("Named")).toEqual([words, true, false]);
    const kept = control(container, "Kept");
    kept.focus();
    press(kept, "ArrowUp");
    await settle();
    expect(data.kept).toBe("1234.50");
  });
});
