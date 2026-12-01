import { describe, expect, it } from "vite-plus/test";
import { nextTick } from "vue";
import { fieldOf, mountForm } from "./helpers";

// A read-only dropdown / radio group still changed: a native `<select>` and a
// native radio ignore `readonly`. The dropdown now reads as a read-only input
// (its value submitted by a hidden input); the radios other than the checked one
// are disabled. The editable ones are unchanged.

async function mountChoices() {
  const { ReadonlyChoices } = await import("./fixtures/readonly-forms.as");
  return mountForm(ReadonlyChoices, {
    initialValue: { status: "done", level: "high", stage: "draft", size: "low" },
  });
}

describe("a read-only select cannot change", () => {
  it("renders a read-only input with the option's label, not a <select>", async () => {
    const { wrapper } = await mountChoices();
    const field = fieldOf(wrapper, "Status");
    expect(field.find("select").exists()).toBe(false);
    const input = field.find<HTMLInputElement>("input[type=text]");
    expect(input.attributes("readonly")).toBeDefined();
    expect(input.attributes("disabled")).toBeUndefined();
    expect(input.element.value).toBe("Done");
    // the label points at it
    expect(field.find("label").attributes("for")).toBe(input.attributes("id"));
    // the value rides a hidden input for a native form, as the select's did
    const hidden = field.find<HTMLInputElement>("input[type=hidden]");
    expect(hidden.attributes("name")).toBe("status");
    expect(hidden.element.value).toBe("done");
  });

  it("typing, change events and keys leave the model unchanged", async () => {
    const { wrapper, formData } = await mountChoices();
    const input = fieldOf(wrapper, "Status").find("input[type=text]");
    await input.setValue("draft");
    await input.trigger("change");
    await input.trigger("keydown", { key: "ArrowDown" });
    await input.trigger("keydown", { key: "d" });
    await input.trigger("blur");
    await nextTick();
    expect(formData.value.status).toBe("done");
  });

  it("an empty read-only select shows its placeholder", async () => {
    const { wrapper } = await mountChoices();
    const input = fieldOf(wrapper, "Phase").find<HTMLInputElement>("input[type=text]");
    expect(input.element.value).toBe("");
    expect(input.attributes("placeholder")).toBe("Pick a phase");
  });

  it("follows a programmatic change", async () => {
    const { wrapper, formData } = await mountChoices();
    formData.value.status = "draft";
    await nextTick();
    const field = fieldOf(wrapper, "Status");
    expect(field.find<HTMLInputElement>("input[type=text]").element.value).toBe("Draft");
    expect(field.find<HTMLInputElement>("input[type=hidden]").element.value).toBe("draft");
  });

  it("an editable select still changes the model", async () => {
    const { wrapper, formData } = await mountChoices();
    const select = fieldOf(wrapper, "Stage").find("select");
    expect(select.exists()).toBe(true);
    await select.setValue("done");
    expect(formData.value.stage).toBe("done");
  });
});

describe("a read-only radio group cannot change", () => {
  it("only the checked radio is enabled; checking another leaves the model unchanged", async () => {
    const { wrapper, formData } = await mountChoices();
    const field = fieldOf(wrapper, "Level");
    expect(field.find("[role=radiogroup]").attributes("aria-readonly")).toBe("true");
    const [low, high] = field.findAll<HTMLInputElement>("input[type=radio]");
    expect(high!.element.checked).toBe(true);
    expect(high!.attributes("disabled")).toBeUndefined();
    expect(low!.attributes("disabled")).toBeDefined();
    await low!.setValue(true);
    await low!.trigger("click");
    await nextTick();
    expect(formData.value.level).toBe("high");
  });

  it("an editable radio group still changes the model", async () => {
    const { wrapper, formData } = await mountChoices();
    const field = fieldOf(wrapper, "Size");
    expect(field.find("[role=radiogroup]").attributes("aria-readonly")).toBeUndefined();
    const radios = field.findAll<HTMLInputElement>("input[type=radio]");
    for (const radio of radios) expect(radio.attributes("disabled")).toBeUndefined();
    await radios[1]!.setValue(true);
    expect(formData.value.size).toBe("high");
  });
});
