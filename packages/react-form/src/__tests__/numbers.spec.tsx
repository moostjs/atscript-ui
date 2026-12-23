import { describe, expect, it } from "vitest";
import { NumbersForm } from "./fixtures/forms.as";
import { renderForm } from "./form-helpers";
import { control, input, press, settle } from "./helpers";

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
