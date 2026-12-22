import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { arrayType, fieldOf, mountForm, objectType, stringProp } from "./helpers";
import { OptionalModeForm } from "./fixtures/optional-mode-forms.as";

// The default inputs bind the element refs of the composables they use
// (`useAsTriStateCheckbox().inputRef`, `useAsFocusFirstAfter().rootRef`,
// `useAsDualInput().integerInput` / `.decimalInput`) in their templates; each
// behaviour below reads one of them.

afterEach(() => {
  document.body.innerHTML = "";
});

describe("default inputs bind their composables' element refs", () => {
  // WHY: `indeterminate` is a DOM property, set through AsCheckbox's `inputRef`.
  it("an unset technical optional checkbox is indeterminate", async () => {
    const { wrapper } = mountForm(OptionalModeForm, {
      optionalMode: "technical",
      initialValue: {},
    });
    await nextTick();
    const box = fieldOf(wrapper, "Active").find<HTMLInputElement>("input[type=checkbox]");
    expect(box.element.indeterminate).toBe(true);
    wrapper.unmount();
  });

  // WHY: AsFieldShell focuses the input it reveals through its `rootRef`.
  it("switching on a technical optional field from Not set focuses its input", async () => {
    const { wrapper } = mountForm(OptionalModeForm, {
      optionalMode: "technical",
      initialValue: {},
      attachTo: document.body,
    });
    await nextTick();
    await fieldOf(wrapper, "Note").find(".as-no-data").trigger("click");
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(fieldOf(wrapper, "Note").find("input").element),
    );
    wrapper.unmount();
  });

  // WHY: AsCollapsible focuses the added item through its `rootRef`.
  it("Add item focuses the new item's input", async () => {
    const type = objectType({ items: arrayType(stringProp()) });
    const { wrapper } = mountForm(type, { attachTo: document.body });
    await wrapper.find(".as-array-add-btn").trigger("click");
    await vi.waitFor(() => expect(document.activeElement?.tagName).toBe("INPUT"));
    expect(document.activeElement).toBe(wrapper.find("input").element);
    wrapper.unmount();
  });

  // WHY: AsDecimal moves focus to the decimals through its `decimalInput`.
  it("the decimal separator typed in the integer half moves focus to the decimals", async () => {
    const { wrapper } = mountForm(OptionalModeForm, {
      initialValue: { price: "4.50" },
      attachTo: document.body,
    });
    await nextTick();
    const integer = fieldOf(wrapper, "Price").find<HTMLInputElement>(".as-decimal-integer");
    integer.element.focus();
    integer.element.value = "4.";
    integer.element.setSelectionRange(2, 2);
    integer.element.dispatchEvent(
      new InputEvent("input", { bubbles: true, inputType: "insertText", data: "." }),
    );
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        fieldOf(wrapper, "Price").find(".as-decimal-decimal").element,
      ),
    );
    wrapper.unmount();
  });

  // WHY: AsDecimal moves focus back to the integer half through its `integerInput`.
  it("ArrowLeft at the start of the decimals moves focus to the integer half", async () => {
    const { wrapper } = mountForm(OptionalModeForm, {
      initialValue: { price: "4.50" },
      attachTo: document.body,
    });
    await nextTick();
    const decimal = fieldOf(wrapper, "Price").find<HTMLInputElement>(".as-decimal-decimal");
    decimal.element.focus();
    decimal.element.setSelectionRange(0, 0);
    await decimal.trigger("keydown", { key: "ArrowLeft" });
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        fieldOf(wrapper, "Price").find(".as-decimal-integer").element,
      ),
    );
    wrapper.unmount();
  });
});
