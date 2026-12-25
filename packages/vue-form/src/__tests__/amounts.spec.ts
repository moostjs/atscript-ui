import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, reactive, ref } from "vue";
import AsForm from "../components/as-form.vue";
import AsNumber from "../components/defaults/as-number.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { provideAsLocale } from "../composables/use-as-locale";
import type { AsFormExposed } from "../index";
import { fieldOf } from "./helpers";
import { AmountForm } from "./fixtures/amounts.as";

// Amounts stored in the smallest unit: the inputs show and take the main unit, the data
// (submit, patch) has the stored number.

enableAutoUnmount(afterEach);

const INT = ".as-decimal-integer";
const DEC = ".as-decimal-decimal";

async function form(
  value: Record<string, unknown> = {},
  locale = "en-US",
  types = {},
  trackChanges = false,
) {
  const formData = reactive({ value: { tip: null, lines: [], ...value } as Record<string, any> });
  const submit = vi.fn();
  const error = vi.fn();
  const def = createFormDef(AmountForm as unknown as TAtscriptAnnotatedType);
  const handle = ref<AsFormExposed>();
  const Host = defineComponent({
    setup() {
      provideAsLocale(() => locale);
      return () =>
        h(AsForm, {
          ref: handle,
          def,
          formData,
          types: { ...createDefaultTypes(), ...types },
          trackChanges,
          onSubmit: submit,
          onError: error,
        });
    },
  });
  const w = mount(Host, { attachTo: document.body });
  await nextTick();
  const field = (label: string) => fieldOf(w, label);
  return {
    w,
    handle,
    data: formData.value,
    field,
    submit,
    error,
    shown: (label: string) =>
      field(label)
        .findAll<HTMLInputElement>("input")
        .map((i) => i.element.value),
    /** Text that replaces what the input holds: typed, or put there by a paste. */
    async put(label: string, text: string) {
      const input = field(label).find<HTMLInputElement>(`${INT}, input`).element;
      input.focus();
      await nextTick();
      input.value = text;
      input.setSelectionRange(text.length, text.length);
      input.dispatchEvent(
        new InputEvent("input", { data: text, inputType: "insertText", bubbles: true }),
      );
      await nextTick();
      // the separator took the focus on to the decimals
      (document.activeElement as HTMLElement).blur();
      await nextTick();
    },
    async currency(code: string | undefined) {
      formData.value.currency = code;
      await nextTick();
      await nextTick();
    },
  };
}

describe("an amount in the smallest unit", () => {
  it.each([
    ["en-US", "19.99", 1999, ["19", "99"]],
    ["en-US", "1,234.50", 123450, ["1,234", "50"]],
    ["de-DE", "1.234,50", 123450, ["1.234", "50"]],
    ["de-DE", "1.234,50 €", 123450, ["1.234", "50"]],
    ["en-US", "-0.05", -5, ["-0", "05"]],
    // cut, not rounded
    ["en-US", "19.999", 1999, ["19", "99"]],
  ])("%s: %s", async (locale, text, stored, shown) => {
    const f = await form({ currency: "EUR", total: 5 }, locale);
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
    expect(f.field("Total").find(".as-prefix").text()).toBe("€");
    expect(f.field("Total").find(INT).attributes("inputmode")).toBe("decimal");
    expect(f.field("Fee").find(INT).attributes("inputmode")).toBe("text");
    expect(f.shown("Balance")).toEqual(["1,000", "00"]);
    expect(f.field("Balance").find(INT).attributes("readonly")).toBeDefined();
    await f.currency("KWD");
    expect(f.shown("Total")).toEqual(["19", "990"]);
    expect(f.data.total).toBe(19990);
    // no digits, no second half
    await f.currency("JPY");
    expect(f.shown("Total")).toEqual(["19"]);
    expect(f.data.total).toBe(19);
  });

  it("empty is empty, in a nullable one too", async () => {
    const f = await form({ currency: "EUR", total: 1999, tip: 5 });
    expect(f.shown("Tip")).toEqual(["0", "05"]);
    for (const half of [DEC, INT]) await f.field("Total").find(half).setValue("");
    (document.activeElement as HTMLElement).blur();
    await nextTick();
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
    await nextTick();
    await nextTick();
    expect(f.data.lines).toEqual([
      { currency: "EUR", amount: 199900 },
      { currency: "EUR", amount: 1999 },
    ]);
  });

  it("without a currency it is locked and says what to do", async () => {
    const f = await form({ total: 1999 });
    const integer = () => f.field("Total").find<HTMLInputElement>(INT);
    expect(integer().element.readOnly).toBe(true);
    expect(f.shown("Total")).toEqual(["1,999"]);
    expect(f.field("Total").text()).toContain("Choose a currency first");
    expect(f.field("Total").find(".as-prefix").exists()).toBe(false);
    // the hint is what a screen reader reads with the input
    const described = integer().attributes("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent).join(" ")).toContain(
      "Choose a currency first",
    );
    await f.currency("EUR");
    expect(integer().element.readOnly).toBe(false);
    expect(f.shown("Total")).toEqual(["19", "99"]);
    expect(f.field("Total").text()).toContain("With tax");
    await f.currency("ZZZ");
    expect(f.field("Total").text()).toContain("The currency ZZZ is not known here");
  });

  it("is refused in the words of the input and submitted as it is stored", async () => {
    const f = await form({ currency: "EUR", total: 5 });
    await f.w.find("form").trigger("submit");
    expect(f.submit).not.toHaveBeenCalled();
    expect(f.field("Total").text()).toContain("Expected minimum €0.10, got €0.05");
    await f.put("Total", "19.99");
    await f.w.find("form").trigger("submit");
    expect(f.submit.mock.calls[0]![0]).toMatchObject({ currency: "EUR", total: 1999 });
  });

  it("the plain number input takes the main unit too", async () => {
    const f = await form({ currency: "EUR", total: 1999 }, "de-DE", { decimal: AsNumber });
    expect(f.shown("Total")).toEqual(["19,99"]);
    await f.put("Total", "1.234,5");
    expect(f.data.total).toBe(123450);
    expect(f.w.find(DEC).exists()).toBe(false);
  });

  it("a changed amount is saved with its currency, and is the only change", async () => {
    const f = await form({ currency: "EUR", total: 1999, price: "1.50" }, "en-US", {}, true);
    const { getChanges, getPatch } = f.handle.value!;
    expect(getPatch()).toEqual({});
    await f.put("Total", "25.00");
    expect(getPatch()).toEqual({ total: 2500, currency: "EUR" });
    expect(getChanges().map((change) => change.path)).toEqual(["total"]);
    await f.put("Total", "19.99");
    await f.put("Price", "25.00");
    expect(getPatch()).toEqual({ price: "25.00", currency: "EUR" });
  });
});
