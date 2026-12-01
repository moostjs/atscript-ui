import { describe, expect, it } from "vite-plus/test";
import type { VueWrapper } from "@vue/test-utils";
import { nextTick } from "vue";
import { fieldOf, mountForm as mountAnyForm } from "./helpers";

// These tests pin the technical (tri-state) optional machinery — "Not set", the
// unset ×, the held editor — which stays supported (since 0.1.205 the default is
// business).
const mountForm: typeof mountAnyForm = (type, opts) =>
  mountAnyForm(type, { optionalMode: "technical", ...opts });

// A disabled or read-only optional field left unset showed a clickable "Not set"
// placeholder — and an object / array / tuple / union an "Add …" button: a click
// or a key switched the field on. They are inert now; an editable one still
// switches on.

async function mountUnset() {
  const { LockedUnsetOptionals } = await import("./fixtures/readonly-forms.as");
  return mountForm(LockedUnsetOptionals, { initialValue: {} });
}

const PLACEHOLDER = ".as-no-data, .as-no-data-textarea";

function addButton(wrapper: VueWrapper, label: string) {
  const button = wrapper.findAll(".as-object-empty-add").find((b) => b.text() === `Add ${label}`);
  if (!button) throw new Error(`no "Add ${label}" button`);
  return button;
}

describe("an unset disabled / read-only optional field cannot be switched on", () => {
  it.each([
    ["Note", "note"], // disabled
    ["Code", "code"], // read-only
    ["Memo", "memo"], // read-only textarea
    ["Status", "status"], // read-only select
  ])("%s: the 'Not set' placeholder is inert to click and keys", async (label, key) => {
    const { wrapper, formData } = await mountUnset();
    const field = fieldOf(wrapper, label);
    const placeholder = field.find(PLACEHOLDER);
    expect(placeholder.exists()).toBe(true);
    // not a button: no role, not focusable, marked for styling
    expect(placeholder.attributes("role")).toBeUndefined();
    expect(placeholder.attributes("tabindex")).toBeUndefined();
    expect(placeholder.attributes("data-disabled")).toBe("");
    // no "Click to edit" hover swap
    await placeholder.trigger("mouseenter");
    expect(placeholder.text()).toBe("Not set");

    await placeholder.trigger("click");
    await placeholder.trigger("keydown.enter");
    await placeholder.trigger("keydown.space");
    await nextTick();
    expect(formData.value[key]).toBeUndefined();
    expect(field.find(PLACEHOLDER).exists()).toBe(true);
    expect(field.find("input, select, textarea").exists()).toBe(false);
  });

  it.each([
    ["Address", "address"], // read-only object
    ["Tags", "tags"], // disabled array
    ["Point", "point"], // read-only tuple
    ["Contact", "contact"], // read-only union
  ])("%s: the 'Add' button is disabled and switches nothing on", async (label, key) => {
    const { wrapper, formData } = await mountUnset();
    const button = addButton(wrapper, label);
    expect(button.attributes("disabled")).toBeDefined();
    await button.trigger("click");
    await nextTick();
    expect(formData.value[key]).toBeUndefined();
    expect(addButton(wrapper, label).exists()).toBe(true);
    expect(wrapper.find(".as-dropdown-menu").exists()).toBe(false);
  });
});

describe("an unset editable optional field still switches on", () => {
  it.each(["click", "keydown.enter", "keydown.space"])(
    "the 'Not set' placeholder is a button: %s switches it on",
    async (event) => {
      const { wrapper, formData } = await mountUnset();
      const field = fieldOf(wrapper, "Open");
      const placeholder = field.find(PLACEHOLDER);
      expect(placeholder.attributes("role")).toBe("button");
      expect(placeholder.attributes("tabindex")).toBe("0");
      expect(placeholder.attributes("data-disabled")).toBeUndefined();
      await placeholder.trigger("mouseenter");
      expect(placeholder.text()).toBe("Click to edit");

      await placeholder.trigger(event);
      await nextTick();
      expect(formData.value.open).toBe("");
      expect(fieldOf(wrapper, "Open").find("input").exists()).toBe(true);
    },
  );

  it("an object's 'Add' button switches it on", async () => {
    const { wrapper, formData } = await mountUnset();
    const button = addButton(wrapper, "Extra");
    expect(button.attributes("disabled")).toBeUndefined();
    await button.trigger("click");
    await nextTick();
    expect(formData.value.extra).toEqual({ info: "" });
  });
});
