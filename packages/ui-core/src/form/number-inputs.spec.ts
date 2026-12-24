import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, watch } from "vue";
import { createDecimal } from "./decimal";
import { createDualInput } from "./dual-input";
import { createNumberInput } from "./number-input";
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

describe("the focus of an amount shown with its grouping", () => {
  // WHY: the render without the grouping dropped the selection, so a typed digit went behind it.
  it("leaves the text without it selected", async () => {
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
    const el = inputElement();
    dual.integerInput.value = el;
    controlled(el, () => dual.integerDisplay.value);
    expect(el.value).toBe("1,234");
    el.addEventListener("focus", dual.onIntegerFocus);
    el.focus();
    await nextTick();
    expect([el.value, el.selectionStart, el.selectionEnd]).toEqual(["1234", 0, 4]);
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
