import { defineAnnotatedType } from "@atscript/typescript/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, watch } from "vue";
import { createDecimal } from "./decimal";
import { createDualInput } from "./dual-input";
import { createDecimalInput, createFieldNumberInput, createNumberInput } from "./number-input";
import { createTriStateCheckbox } from "./tri-state-checkbox";

afterEach(() => {
  document.body.innerHTML = "";
});

function inputElement(): HTMLInputElement {
  const el = document.createElement("input");
  document.body.append(el);
  return el;
}

/** An input a framework controls: after each event it writes the shown text into the element. */
function controlled(el: HTMLInputElement, shown: () => string) {
  const render = () => {
    if (el.value !== shown()) el.value = shown();
  };
  render();
  watch(shown, render);
  return {
    async type(data: string, handler: (e: Event) => void) {
      const at = el.selectionStart!;
      el.value = el.value.slice(0, at) + data + el.value.slice(el.selectionEnd!);
      el.setSelectionRange(at + data.length, at + data.length);
      const event = new InputEvent("input", { data, bubbles: true });
      el.addEventListener("input", handler, { once: true });
      el.dispatchEvent(event);
      render();
      await nextTick();
    },
  };
}

describe("createDecimal", () => {
  function setup() {
    const value = ref<string | number | null>("10.75");
    const scale = ref(2);
    const decimal = createDecimal({
      modelValue: () => value.value,
      scale: () => scale.value,
      locale: () => "en-US",
      onCommit: (v) => (value.value = v),
    });
    return { value, scale, decimal };
  }

  it("a shrinking scale rounds the value while started, and at the next start", async () => {
    const { value, scale, decimal } = setup();
    decimal.start()();
    scale.value = 0;
    await nextTick();
    expect(value.value).toBe("10.75");
    const stop = decimal.start();
    expect(value.value).toBe("10");
    stop();
  });

  it("creating and starting it write nothing", async () => {
    const { value, decimal } = setup();
    decimal.start();
    await nextTick();
    expect(value.value).toBe("10.75");
    expect(decimal.parts.value).toEqual({ sign: "", integer: "10", decimal: "75" });
  });
});

describe("createDualInput", () => {
  // WHY: a framework that writes the shown text back after each event put the caret at the end.
  it("keeps the caret in the middle when the input is rendered again", async () => {
    const value = ref<string | number | null>("1234.50");
    const decimal = createDecimal({
      modelValue: () => value.value,
      scale: () => 2,
      locale: () => "en-US",
      onCommit: (v) => (value.value = v),
    });
    const dual = createDualInput({
      scale: () => decimal.scale.value,
      decimalSeparator: () => ".",
      thousandsSeparator: () => ",",
      parts: () => decimal.parts.value,
      rawValue: () => decimal.rawValue.value,
      setFromParts: decimal.setFromParts,
      setFromInput: decimal.setFromInput,
    });
    const el = inputElement();
    dual.integerInput.value = el;
    const input = controlled(el, () => dual.integerDisplay.value);
    expect(el.value).toBe("1,234");
    el.focus();
    dual.onIntegerFocus();
    await nextTick();
    expect(el.value).toBe("1234");
    el.setSelectionRange(2, 2);
    await input.type("9", dual.onIntegerInput);
    expect([el.value, el.selectionStart]).toEqual(["12934", 3]);
    expect(value.value).toBe("12934.50");
    await input.type("8", dual.onIntegerInput);
    expect([el.value, el.selectionStart]).toEqual(["129834", 4]);
  });
});

describe("the focus of an amount", () => {
  /** Both halves on the page, wired as a renderer does it. */
  function setup() {
    const value = ref<string | number | null>("1234.50");
    const decimal = createDecimal({
      modelValue: () => value.value,
      scale: () => 2,
      locale: () => "en-US",
      onCommit: (v) => (value.value = v),
    });
    const dual = createDualInput({
      scale: () => decimal.scale.value,
      decimalSeparator: () => ".",
      parts: () => decimal.parts.value,
      rawValue: () => decimal.rawValue.value,
      setFromParts: decimal.setFromParts,
      setFromInput: decimal.setFromInput,
    });
    const [integer, decimals] = [inputElement(), inputElement()];
    dual.integerInput.value = integer;
    dual.decimalInput.value = decimals;
    controlled(integer, () => dual.integerDisplay.value);
    controlled(decimals, () => dual.decimalDisplay.value);
    integer.addEventListener("focus", dual.onIntegerFocus);
    integer.addEventListener("keydown", dual.onIntegerKeydown);
    decimals.addEventListener("focus", dual.onDecimalFocus);
    decimals.addEventListener("keydown", dual.onDecimalKeydown);
    for (const el of [integer, decimals]) el.addEventListener("blur", dual.onBlurAll);
    const press = async (el: HTMLInputElement, key: string) => {
      el.dispatchEvent(new KeyboardEvent("keydown", { key, cancelable: true }));
      await nextTick();
      await nextTick();
    };
    const state = (el: HTMLInputElement) => [el.value, el.selectionStart, el.selectionEnd];
    return { value, dual, integer, decimals, press, state };
  }

  // WHY: the render without the grouping dropped the selection, so a typed digit went behind it.
  it("leaves the text without the grouping selected", async () => {
    const { integer, state } = setup();
    expect(integer.value).toBe("1,234");
    integer.focus();
    await nextTick();
    expect(state(integer)).toEqual(["1234", 0, 4]);
  });

  // WHY: a focus from the other half was taken for the one of the arrow keys, which places the caret.
  it("selects a half that Tab or a click brings the focus to from the other one", async () => {
    const { integer, decimals } = setup();
    for (const [from, to] of [
      [integer, decimals],
      [decimals, integer],
    ] as const) {
      from.focus();
      to.focus();
      await nextTick();
      const click = new MouseEvent("mouseup", { cancelable: true });
      to.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(true);
    }
  });

  // WHY: React removes the decimals of a yen amount without a blur; back in dinars, they showed
  // what had been typed in euros next to another amount.
  it("in the decimals does not hide a value written from outside", () => {
    const { value, decimals, dual } = setup();
    decimals.focus();
    expect(dual.decimalDisplay.value).toBe("50");
    value.value = "1234.00";
    expect(dual.decimalDisplay.value).not.toBe("50");
    value.value = "7.25";
    expect(dual.decimalDisplay.value).toBe("25");
  });

  it("the arrow keys and Backspace place the caret in the other half", async () => {
    const { integer, decimals, press, state } = setup();
    integer.focus();
    integer.setSelectionRange(4, 4);
    await press(integer, "ArrowRight");
    expect(document.activeElement).toBe(decimals);
    expect(state(decimals)).toEqual(["50", 0, 0]);
    for (const key of ["ArrowLeft", "Backspace"]) {
      decimals.focus();
      decimals.setSelectionRange(0, 0);
      await press(decimals, key);
      expect(document.activeElement).toBe(integer);
      expect(state(integer)).toEqual(["1234", 4, 4]);
      const click = new MouseEvent("mouseup", { cancelable: true });
      integer.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(false);
    }
  });
});

describe("createNumberInput", () => {
  function setup(initial: number | null) {
    const value = ref<number | null>(initial);
    const onBlur = vi.fn();
    const number = createNumberInput({
      modelValue: () => value.value,
      locale: () => "en-US",
      onCommit: (v) => (value.value = v),
      onBlur,
    });
    const el = inputElement();
    el.focus();
    return { value, onBlur, number, el, input: controlled(el, () => number.editValue.value) };
  }

  it("holds what is typed on the way to a number, until the blur", async () => {
    const { value, number, el, input } = setup(null);
    await input.type("1", number.onInput);
    await input.type(".", number.onInput);
    expect([el.value, value.value]).toEqual(["1.", 1]);
    await input.type("0", number.onInput);
    expect([el.value, value.value]).toEqual(["1.0", 1]);
    number.onBlur();
    expect(number.editValue.value).toBe("1");
  });

  it("shows a value from outside instead of the typed text, and steps", async () => {
    const { value, number, input } = setup(3);
    await input.type("4.", number.onInput);
    value.value = 7;
    expect(number.editValue.value).toBe("7");
    number.onKeydown(new KeyboardEvent("keydown", { key: "ArrowUp" }));
    expect(value.value).toBe(8);
  });
});

describe("createTriStateCheckbox", () => {
  it("writes the element's indeterminate while started", async () => {
    const value = ref<boolean>();
    const box = createTriStateCheckbox({
      modelValue: () => value.value,
      onCommit: (v) => (value.value = v),
    });
    const el = inputElement();
    el.type = "checkbox";
    box.inputRef.value = el;
    await nextTick();
    expect(el.indeterminate).toBe(false);
    box.start()();
    const stop = box.start();
    await nextTick();
    expect(el.indeterminate).toBe(true);
    value.value = true;
    await nextTick();
    expect([el.indeterminate, box.checked.value]).toEqual([false, true]);
    stop();
    value.value = undefined;
    await nextTick();
    expect(el.indeterminate).toBe(false);
  });
});

describe("createDecimalInput", () => {
  function setup(
    initial: string | number | null | undefined,
    { scale = 2, storageScale = 4 as number | undefined, locale = "en-US" } = {},
  ) {
    const value = ref(initial);
    const decimal = createDecimalInput({
      modelValue: () => value.value,
      scale: () => scale,
      storageScale: () => storageScale,
      locale: () => locale,
      onCommit: (v) => (value.value = v),
    });
    const el = inputElement();
    const input = controlled(el, () => decimal.editValue.value);
    el.addEventListener("focus", decimal.onFocus);
    el.addEventListener("blur", decimal.onBlur);
    el.addEventListener("keydown", decimal.onKeydown);
    const type = async (text: string) => {
      for (const char of text) await input.type(char, decimal.onInput);
    };
    const empty = () => {
      el.select();
      return input.type("", decimal.onInput);
    };
    const step = (key: string) => el.dispatchEvent(new KeyboardEvent("keydown", { key }));
    return { value, el, type, empty, step };
  }

  it("shows the value as the locale writes it, and without grouping while it is edited", async () => {
    const { value, el, type } = setup("1234.5000");
    expect(el.value).toBe("1,234.50");
    el.focus();
    expect([el.value, el.selectionStart, el.selectionEnd]).toEqual(["1234.50", 0, 7]);
    el.setSelectionRange(1, 2);
    await type("9");
    expect([value.value, el.value]).toEqual(["1934.5000", "1934.50"]);
    el.blur();
    await nextTick();
    expect(el.value).toBe("1,934.50");
  });

  it("keeps the text as typed, and writes a text into an empty value", async () => {
    const { value, el, type, empty } = setup(undefined, { locale: "de-DE" });
    el.focus();
    await type("12,");
    expect([value.value, el.value]).toEqual(["12.0000", "12,"]);
    await type("5");
    expect([value.value, el.value]).toEqual(["12.5000", "12,5"]);
    el.blur();
    await nextTick();
    expect(el.value).toBe("12,50");
    el.focus();
    await empty();
    expect(value.value).toBe(null);
  });

  it("leaves out digits past the scale, the caret behind the typed one", async () => {
    const { value, el, type } = setup("1.25");
    el.focus();
    el.setSelectionRange(3, 3);
    await type("9");
    expect([value.value, el.value, el.selectionStart]).toEqual(["1.2900", "1.29", 4]);
    await type("7");
    expect([value.value, el.value]).toEqual(["1.2900", "1.29"]);
    const yen = setup("", { scale: 0, storageScale: 0 });
    yen.el.focus();
    await yen.type("12.5");
    expect([yen.value.value, yen.el.value]).toEqual(["125", "125"]);
  });

  it("the arrow keys lose no digit, and cross zero", () => {
    const { value, step } = setup("12345678901234567.89", { storageScale: 2 });
    step("ArrowUp");
    expect(value.value).toBe("12345678901234568.89");
    value.value = "0.25";
    step("ArrowDown");
    expect(value.value).toBe("-0.75");
    step("ArrowUp");
    expect(value.value).toBe("0.25");
    value.value = null;
    step("ArrowDown");
    expect(value.value).toBe("-1.00");
  });

  it("a number stays one", async () => {
    const { value, el, type } = setup(5);
    el.focus();
    await type("7");
    expect(value.value).toBe(7);
  });
});

// WHY: a number was written into a decimal, which the form then refused.
it.each([
  ["number", 7],
  ["decimal", "7.00"],
  ["long", "7"],
] as const)("the input of a %s field writes %j", async (designType, written) => {
  const value = ref<string | number | null>();
  const number = createFieldNumberInput(defineAnnotatedType().designType(designType).$type, {
    modelValue: () => value.value,
    locale: () => "en-US",
    onCommit: (v) => (value.value = v),
  });
  number.start();
  const el = inputElement();
  await controlled(el, () => number.editValue.value).type("7", number.onInput);
  expect(value.value).toBe(written);
});
