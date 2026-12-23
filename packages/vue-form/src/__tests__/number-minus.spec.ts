import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { h, nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { AmountForm } from "./fixtures/amount-form.as";

enableAutoUnmount(afterEach);

/** The integer half of an amount, all of it or `selected` selected, and what types into it. */
async function edit(amount: string, selected?: [start: number, end: number]) {
  const data = reactive({ value: { amount } });
  const def = createFormDef(AmountForm);
  const types = createDefaultTypes();
  const wrapper = mount(() => h(AsForm, { def, formData: data, types }), {
    attachTo: document.body,
  });
  wrapper.find<HTMLInputElement>(".as-decimal-integer").element.focus();
  await nextTick();
  const focused = () => document.activeElement as HTMLInputElement;
  focused().setSelectionRange(...(selected ?? [0, focused().value.length]));
  /** As a browser does: a key that nobody took goes into the text, over what is selected. */
  async function type(text: string) {
    for (const key of text) {
      const el = focused();
      const press = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      if (el.dispatchEvent(press)) {
        const start = el.selectionStart!;
        el.value = el.value.slice(0, start) + key + el.value.slice(el.selectionEnd!);
        el.setSelectionRange(start + 1, start + 1);
        el.dispatchEvent(new InputEvent("input", { data: key, bubbles: true }));
      }
      await nextTick();
      await nextTick();
    }
  }
  return { type, focused, amount: () => data.value.amount };
}

describe("a minus typed over a selection", () => {
  // WHY: the minus flipped the sign and dropped the selection, so the digits went behind the old
  // ones: `-5,5` over 1234.56 was -12345.50.
  it.each([
    ["1234.56", "-5,5", "-5.50"],
    ["-1234.56", "-5,5", "-5.50"],
    ["1234.56", "-5", "-5.56"],
    ["0.00", "-5,5", "-5.50"],
  ])("%s, all selected, then %s", async (before, text, after) => {
    const { type, amount } = await edit(before);
    await type(text);
    expect(amount()).toBe(after);
  });

  it("over some of the digits, the next one replaces those", async () => {
    const { type, focused, amount } = await edit("1234.56", [1, 3]);
    await type("-");
    expect([focused().value, focused().selectionStart, focused().selectionEnd]).toEqual([
      "-1234",
      2,
      4,
    ]);
    await type("9");
    expect(amount()).toBe("-194.56");
  });
});

it("without a selection it flips the sign, and the caret stays where it is", async () => {
  const { type, amount } = await edit("1234.56", [2, 2]);
  await type("-9");
  expect(amount()).toBe("-12934.56");
  await type("-");
  expect(amount()).toBe("12934.56");
});
