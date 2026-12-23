import { createFormDef, isArrayField } from "@atscript/ui";
import { focusQuietly } from "@atscript/ui-core/form";
import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { mountForm } from "./helpers";

// Reka-ui's ComboboxPortal teleports the popup outside the mount wrapper.
// In happy-dom we set `attachTo: document.body` via the helper if needed,
// but for our assertions we query the rendered popup directly from
// `document.body` and exercise the model from script — the option list is
// `props.options`, so the component receives it independently of whether
// the popup is "open" in DOM.

/** Chip labels of the `i`-th multiselect / tags anchor. */
const chips = (
  w: { findAll: (s: string) => { findAll: (s: string) => { text(): string }[] }[] },
  i: number,
) => {
  const anchor = w.findAll(".as-multi-select-anchor")[i]!;
  return anchor.findAll(".as-multi-select-chip-label").map((c) => c.text());
};

describe("AsMultiSelect", () => {
  it("dispatches to multiselect for array of literal-union items", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const def = createFormDef(LiteralUnionMultiselect);
    const field = def.fields.find((f) => f.name === "tags");
    expect(field).toBeDefined();
    expect(isArrayField(field!)).toBe(true);
    expect(field!.customType).toBe("multiselect");

    const { wrapper } = mountForm(LiteralUnionMultiselect);
    expect(wrapper.find(".as-multi-select-root").exists()).toBe(true);
    expect(wrapper.find(".as-multi-select-anchor").exists()).toBe(true);
    expect(wrapper.find(".as-multi-select-input").exists()).toBe(true);
  });

  it("dispatches to multiselect for string[] with @ui.form.options", async () => {
    const { ExplicitOptionsMultiselect } = await import("./fixtures/multiselect-forms.as");
    const def = createFormDef(ExplicitOptionsMultiselect);
    const field = def.fields.find((f) => f.name === "roles");
    expect(field!.customType).toBe("multiselect");

    const { wrapper } = mountForm(ExplicitOptionsMultiselect);
    expect(wrapper.find(".as-multi-select-root").exists()).toBe(true);
  });

  // WHY: the label and the input had one id, so the input had no name for a screen reader.
  it.each(["LiteralUnionMultiselect", "TagsForm"] as const)(
    "the label names the input (%s)",
    async (form) => {
      const forms = await import("./fixtures/multiselect-forms.as");
      const { wrapper } = mountForm(forms[form]);
      const field = wrapper.find(".as-multi-select-field");
      const input = field.find(".as-multi-select-input").element;
      const label = field.find<HTMLLabelElement>("label.as-field-label").element;
      expect(input.id).toBeTruthy();
      expect(label.htmlFor).toBe(input.id);
      expect(field.findAll(`[id="${input.id}"]`)).toHaveLength(1);
    },
  );

  it("plain string[] without options does NOT render as multiselect", async () => {
    const { PlainStringArray } = await import("./fixtures/multiselect-forms.as");
    const def = createFormDef(PlainStringArray);
    const field = def.fields.find((f) => f.name === "items");
    expect(field!.customType).toBeUndefined();

    const { wrapper } = mountForm(PlainStringArray);
    expect(wrapper.find(".as-multi-select-root").exists()).toBe(false);
    // Falls through to AsArray's add button.
    expect(wrapper.find(".as-array-add-btn").exists()).toBe(true);
  });

  it("Tab with the list open stays in the dialog around the field", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    document.body.append(dialog);
    const { wrapper } = mountForm(LiteralUnionMultiselect, { attachTo: dialog });
    const input = wrapper.find<HTMLInputElement>(".as-multi-select-input");
    input.element.focus();
    await flushPromises();
    expect(input.attributes("aria-expanded")).toBe("true");
    await input.trigger("keydown", { key: "Tab", shiftKey: true });
    const last = [...dialog.querySelectorAll<HTMLElement>("button")].at(-1);
    expect(document.activeElement).toBe(last);
    wrapper.unmount();
    dialog.remove();
  });

  it("writing to the model surfaces chips inside the anchor", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper, formData } = mountForm(LiteralUnionMultiselect);

    expect(formData.value.tags).toEqual([]);
    expect(wrapper.findAll(".as-multi-select-chip").length).toBe(0);

    formData.value.tags = ["a", "c"];
    await nextTick();

    const chips = wrapper.findAll(".as-multi-select-chip");
    expect(chips.length).toBe(2);
    expect(chips[0]!.text()).toContain("a");
    expect(chips[1]!.text()).toContain("c");
  });

  // WHY: as for the reference picker, Tab must not land on the scrolling list.
  it("the list's scrolling box is out of the tab order", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper } = mountForm(LiteralUnionMultiselect, { attachTo: document.body });
    await wrapper.find(".as-multi-select-input").trigger("focus");
    await flushPromises();
    const box = document.querySelector(".as-multi-select-viewport")!;
    expect(box.getAttribute("tabindex")).toBe("-1");
    wrapper.unmount();
  });

  // WHY: a focus the form moves (a removed array row) must not open a list by itself.
  it("a quiet focus leaves the list closed", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper } = mountForm(LiteralUnionMultiselect, { attachTo: document.body });
    const input = wrapper.find<HTMLInputElement>(".as-multi-select-input").element;
    focusQuietly(input);
    await flushPromises();
    expect(document.activeElement).toBe(input);
    expect(document.querySelector(".as-multi-select-viewport")).toBeNull();
    input.blur();
    input.focus();
    await flushPromises();
    expect(document.querySelector(".as-multi-select-viewport")).not.toBeNull();
    wrapper.unmount();
  });

  // WHY: the button that had the focus is gone, and the focus went to the page.
  it("a press of its buttons keeps the focus in it, and is told once", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper, formData } = mountForm(LiteralUnionMultiselect, {
      initialValue: { tags: ["a", "b", "c"] },
      attachTo: document.body,
    });
    const updates = () => (wrapper.emitted("change") ?? []).map(([type, , value]) => [type, value]);
    const input = wrapper.find<HTMLInputElement>(".as-multi-select-input").element;
    const press = async (button: HTMLElement) => {
      button.focus();
      button.click();
      await flushPromises();
      return document.activeElement;
    };
    const chipButtons = () =>
      wrapper.findAll<HTMLElement>(".as-multi-select-chip-remove").map((button) => button.element);
    const isOpen = () => document.querySelector(".as-multi-select-viewport") !== null;

    const [first, second, third] = chipButtons();
    expect(await press(second!)).toBe(third);
    expect(await press(third!)).toBe(first);
    expect(updates()).toEqual([
      ["update", ["a", "c"]],
      ["update", ["a"]],
    ]);
    expect(await press(wrapper.find<HTMLElement>(".as-multi-select-clear").element)).toBe(input);
    expect(isOpen()).toBe(false);
    input.blur();
    expect(updates().slice(2)).toEqual([["update", []]]);

    input.focus();
    await flushPromises();
    const [selectAll, clear] = document.querySelectorAll<HTMLButtonElement>(
      ".as-multi-select-footer-action",
    );
    expect(await press(selectAll!)).toBe(input);
    expect(await press(clear!)).toBe(input);
    expect(await press(selectAll!)).toBe(input);
    expect([isOpen(), updates().length]).toEqual([true, 3]);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flushPromises();
    expect([isOpen(), updates().length]).toEqual([false, 3]);
    input.blur();
    expect(updates().slice(3)).toEqual([["update", ["a", "b", "c"]]]);
    expect(formData.value.tags).toEqual(["a", "b", "c"]);
    wrapper.unmount();
  });

  // WHY: the button of the last tag is gone with it, and the focus went to the page.
  it("the × of a tag keeps the focus in the field: the next one, the one before, the input", async () => {
    const { TagsForm } = await import("./fixtures/multiselect-forms.as");
    const { wrapper, formData } = mountForm(TagsForm, {
      initialValue: { synonyms: ["a", "b", "c"] },
      attachTo: document.body,
    });
    await flushPromises();
    const field = wrapper.find(".as-multi-select-field");
    const buttons = () =>
      field.findAll<HTMLElement>(".as-multi-select-chip-remove").map(({ element }) => element);
    const press = async (button: HTMLElement) => {
      button.focus();
      button.click();
      await flushPromises();
      return document.activeElement;
    };
    expect(await press(buttons()[0]!)).toBe(buttons()[0]);
    expect(formData.value.synonyms).toEqual(["b", "c"]);
    expect(await press(buttons()[1]!)).toBe(buttons()[0]);
    expect(await press(buttons()[0]!)).toBe(field.find(".as-multi-select-input").element);
    expect(formData.value.synonyms).toEqual([]);
    wrapper.unmount();
  });

  // WHY: each chip was a stop of Tab before the input, though its list takes an option back too.
  it.each([
    ["LiteralUnionMultiselect", "tags"],
    ["TagsForm", "synonyms"],
  ] as const)("the buttons of the chips are no stops of Tab (%s)", async (form, name) => {
    const forms = await import("./fixtures/multiselect-forms.as");
    const { wrapper } = mountForm(forms[form], { initialValue: { [name]: ["a", "b"] } });
    const removes = wrapper.findAll<HTMLElement>(".as-multi-select-chip-remove");
    expect(removes.map(({ element }) => element.tabIndex)).toEqual([-1, -1]);
    wrapper.unmount();
  });

  it("clicking a chip's remove button drops that value from the model", async () => {
    const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper, formData } = mountForm(LiteralUnionMultiselect);

    formData.value.tags = ["a", "b", "c"];
    await nextTick();

    const removes = wrapper.findAll(".as-multi-select-chip-remove");
    expect(removes.length).toBe(3);

    await removes[1]!.trigger("click");
    await nextTick();
    expect(formData.value.tags).toEqual(["a", "c"]);

    await wrapper.findAll(".as-multi-select-chip-remove")[0]!.trigger("click");
    await nextTick();
    expect(formData.value.tags).toEqual(["c"]);
  });

  it("respects @expect.minLength / maxLength on the array on submit", async () => {
    const { BoundedMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper, formData } = mountForm(BoundedMultiselect);

    await wrapper.find("form").trigger("submit");
    await nextTick();
    let errors = wrapper.emitted("error");
    expect(errors).toBeTruthy();
    expect(
      (errors![0]![0] as { message: string }[]).some((e) =>
        e.message.includes("At least one tag required"),
      ),
    ).toBe(true);

    formData.value.tags = ["a", "b", "c"];
    await nextTick();
    await wrapper.find("form").trigger("submit");
    await nextTick();
    errors = wrapper.emitted("error");
    expect(errors!.length).toBeGreaterThanOrEqual(2);
    const lastErrors = errors![errors!.length - 1]![0] as { message: string }[];
    expect(lastErrors.some((e) => e.message.includes("At most two tags"))).toBe(true);
  });

  it("disables the combobox input and chip-remove buttons when @ui.form.disabled is set", async () => {
    const { DisabledMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper, formData } = mountForm(DisabledMultiselect);
    formData.value.tags = ["a", "b"];
    await nextTick();

    const input = wrapper.find(".as-multi-select-input");
    expect(input.attributes("disabled")).toBeDefined();

    const removes = wrapper.findAll(".as-multi-select-chip-remove");
    expect(removes.length).toBe(2);
    for (const btn of removes) {
      expect(btn.attributes("disabled")).toBeDefined();
    }
  });

  it("marks the combobox input readonly when @meta.readonly is set", async () => {
    const { ReadonlyMultiselect } = await import("./fixtures/multiselect-forms.as");
    const { wrapper } = mountForm(ReadonlyMultiselect);
    const input = wrapper.find(".as-multi-select-input");
    expect(input.attributes("readonly")).toBeDefined();
  });

  describe("optional + undefined", () => {
    // Mirrors AsSelect/AsInput: optional scalar fields render AsFieldShell's
    // AsNoData placeholder when the model is undefined, not the AsArray-style
    // bordered "Add X" CTA.
    it("renders the AsNoData placeholder instead of the combobox when undefined", async () => {
      const { OptionalMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(OptionalMultiselect);

      expect(formData.value.tags).toBeUndefined();
      const fields = wrapper.findAll(".as-multi-select-field");
      expect(fields.length).toBe(2);
      for (const field of fields) {
        expect(field.find(".as-multi-select-root").exists()).toBe(false);
        expect(field.find(".as-no-data").exists()).toBe(true);
        expect(field.find(".as-object-empty-add").exists()).toBe(false);
      }
    });

    it("clicking the placeholder initializes the model to [] and reveals the combobox", async () => {
      const { OptionalMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(OptionalMultiselect);

      const literalField = wrapper
        .findAll(".as-multi-select-field")
        .find((f) => f.find(".as-field-label").text().includes("Preferred frameworks"))!;
      await literalField.find(".as-no-data").trigger("click");
      await nextTick();

      expect(formData.value.tags).toEqual([]);
      expect(literalField.find(".as-multi-select-root").exists()).toBe(true);
      expect(literalField.findAll(".as-multi-select-chip").length).toBe(0);
    });

    it("clearing via the X button returns to the placeholder state", async () => {
      const { OptionalMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(OptionalMultiselect);

      const literalField = wrapper
        .findAll(".as-multi-select-field")
        .find((f) => f.find(".as-field-label").text().includes("Preferred frameworks"))!;
      await literalField.find(".as-no-data").trigger("click");
      await nextTick();
      expect(formData.value.tags).toEqual([]);

      await literalField.find(".as-field-header-actions .as-field-remove-btn").trigger("click");
      await nextTick();

      expect(formData.value.tags).toBeUndefined();
      expect(literalField.find(".as-multi-select-root").exists()).toBe(false);
      expect(literalField.find(".as-no-data").exists()).toBe(true);
    });
  });

  describe("clear and select-all actions", () => {
    // Reka-ui's ComboboxContent is conditionally rendered based on `open`
    // state; clicks land first on the input (focus → open) and then on
    // popup items. We assert directly against the model + on whether
    // ComboboxContent is still mounted in `document.body`.
    //
    // Portaled popups accumulate in `document.body` across tests (Reka
    // doesn't tear them down on unmount in happy-dom), so always scope
    // queries to the LAST `.as-multi-select-content` to target the
    // currently open popup.
    function footerButtons(): HTMLButtonElement[] {
      const popups = document.body.querySelectorAll(".as-multi-select-content");
      const popup = popups[popups.length - 1] as HTMLElement | undefined;
      if (!popup) return [];
      return Array.from(
        popup.querySelectorAll(".as-multi-select-footer-action"),
      ) as HTMLButtonElement[];
    }

    it("inline clear button: absent when selection is empty, present after a selection", async () => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(LiteralUnionMultiselect);

      expect(wrapper.find(".as-multi-select-clear").exists()).toBe(false);

      formData.value.tags = ["a"];
      await nextTick();
      expect(wrapper.find(".as-multi-select-clear").exists()).toBe(true);
    });

    it("inline clear button: hidden when disabled or readonly even if selection exists", async () => {
      const { DisabledMultiselect } = await import("./fixtures/multiselect-forms.as");
      const disabled = mountForm(DisabledMultiselect);
      disabled.formData.value.tags = ["a"];
      await nextTick();
      expect(disabled.wrapper.find(".as-multi-select-clear").exists()).toBe(false);

      const { ReadonlyMultiselect } = await import("./fixtures/multiselect-forms.as");
      const readonly = mountForm(ReadonlyMultiselect);
      readonly.formData.value.tags = ["a"];
      await nextTick();
      expect(readonly.wrapper.find(".as-multi-select-clear").exists()).toBe(false);
    });

    it("inline clear click: sets the model to [], NOT undefined", async () => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(LiteralUnionMultiselect);

      formData.value.tags = ["a", "b"];
      await nextTick();

      await wrapper.find(".as-multi-select-clear").trigger("click");
      await nextTick();

      expect(formData.value.tags).toEqual([]);
      expect(formData.value.tags).not.toBeUndefined();
    });

    it("inline clear click on an optional field empties array WITHOUT reverting to undefined", async () => {
      // The inline X must not be the path back to undefined — that's the
      // field-shell X. After clicking it, the combobox stays mounted with
      // an empty array.
      const { OptionalMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(OptionalMultiselect);

      const literalField = wrapper
        .findAll(".as-multi-select-field")
        .find((f) => f.find(".as-field-label").text().includes("Preferred frameworks"))!;
      await literalField.find(".as-no-data").trigger("click");
      await nextTick();
      formData.value.tags = ["a", "b"];
      await nextTick();

      await literalField.find(".as-multi-select-clear").trigger("click");
      await nextTick();

      expect(formData.value.tags).toEqual([]);
      expect(literalField.find(".as-multi-select-root").exists()).toBe(true);
      expect(literalField.find(".as-no-data").exists()).toBe(false);
    });

    it("footer Select all click: writes every option key into the model in order", async () => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(LiteralUnionMultiselect);

      const anchor = wrapper.find(".as-multi-select-anchor");
      await anchor.trigger("click");
      await nextTick();

      const [selectAllBtn] = footerButtons();
      expect(selectAllBtn).toBeDefined();
      expect(selectAllBtn!.disabled).toBe(false);

      selectAllBtn!.click();
      await nextTick();

      expect(formData.value.tags).toEqual(["a", "b", "c"]);
      // Popup stays mounted — Select all / Clear must not close it.
      expect(footerButtons().length).toBeGreaterThan(0);
    });

    it("footer Select all: disabled once every option is selected", async () => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(LiteralUnionMultiselect);
      formData.value.tags = ["a", "b", "c"];
      await nextTick();

      await wrapper.find(".as-multi-select-anchor").trigger("click");
      await nextTick();

      const [selectAllBtn] = footerButtons();
      expect(selectAllBtn!.disabled).toBe(true);
    });

    it("footer Clear click: empties the model and keeps the popup open", async () => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper, formData } = mountForm(LiteralUnionMultiselect);
      formData.value.tags = ["a", "b"];
      await nextTick();

      await wrapper.find(".as-multi-select-anchor").trigger("click");
      await nextTick();

      const [, clearBtn] = footerButtons();
      expect(clearBtn).toBeDefined();
      expect(clearBtn!.disabled).toBe(false);

      clearBtn!.click();
      await nextTick();

      expect(formData.value.tags).toEqual([]);
      expect(footerButtons().length).toBeGreaterThan(0);
    });

    it("footer Clear: disabled when nothing is selected", async () => {
      const { LiteralUnionMultiselect } = await import("./fixtures/multiselect-forms.as");
      const { wrapper } = mountForm(LiteralUnionMultiselect);

      await wrapper.find(".as-multi-select-anchor").trigger("click");
      await nextTick();

      const [, clearBtn] = footerButtons();
      expect(clearBtn!.disabled).toBe(true);
    });
  });

  describe("free entry (tags)", () => {
    async function mountTags(initialValue: Record<string, unknown>) {
      const { TagsForm } = await import("./fixtures/multiselect-forms.as");
      return mountForm(TagsForm, { initialValue });
    }
    async function type(
      input: ReturnType<Awaited<ReturnType<typeof mountTags>>["wrapper"]["find"]>,
      text: string,
      key = "Enter",
    ) {
      await input.setValue(text);
      await input.trigger("keydown", { key });
      await nextTick();
      await nextTick();
    }

    it("renders typed values as chips, for `tags` and a multiselect without options", async () => {
      const { wrapper } = await mountTags({ synonyms: ["a"], labels: ["x", "y"] });
      expect(wrapper.find(".as-multi-select-root").exists()).toBe(false);
      expect(chips(wrapper, 0)).toEqual(["a"]);
      expect(chips(wrapper, 1)).toEqual(["x", "y"]);
    });

    it("Enter adds the trimmed value; a uniqueItems array refuses a duplicate", async () => {
      const { wrapper, formData } = await mountTags({ synonyms: ["a"] });
      const input = wrapper.find(".as-multi-select-input");
      await type(input, "  b ");
      expect(formData.value.synonyms).toEqual(["a", "b"]);
      await type(input, "a");
      expect(formData.value.synonyms).toEqual(["a", "b"]);
      await type(input, "   ");
      expect(formData.value.synonyms).toEqual(["a", "b"]);
    });

    it("a value left in the input is added on blur", async () => {
      const { wrapper, formData } = await mountTags({ synonyms: [] });
      const input = wrapper.find(".as-multi-select-input");
      await input.setValue("kept");
      await input.trigger("blur");
      await nextTick();
      expect(formData.value.synonyms).toEqual(["kept"]);
    });

    it("Backspace in an empty input selects, then removes the last chip", async () => {
      const { wrapper, formData } = await mountTags({ synonyms: ["a", "b"] });
      const input = wrapper.find(".as-multi-select-input");
      await input.trigger("keydown", { key: "Backspace" });
      await input.trigger("keydown", { key: "Backspace" });
      await nextTick();
      expect(formData.value.synonyms).toEqual(["a"]);
    });

    it("number items are stored as numbers", async () => {
      const { wrapper, formData } = await mountTags({ synonyms: [], sizes: [] });
      const input = wrapper.findAll(".as-multi-select-input")[1]!;
      await type(input, "42");
      expect(formData.value.sizes).toEqual([42]);
    });
  });
});
