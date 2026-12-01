import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { fieldOf, mountForm } from "./helpers";
import { LongForm } from "./fixtures/long-forms.as";

// `long` (atscript 0.2.31) is a 64-bit integer held as exact text: beyond 2^53 a JS
// number would round it. The form keeps the text from input to submit.
const BIG = "9223372036854775807";

describe("a long field in a form", () => {
  // WHY: a create form round trip — typed digits beyond 2^53 reach the submit exactly.
  // A plain text keyboard: a numeric one has no minus sign on some phones, and a long is signed.
  it("create: a text input; the typed digits are submitted as text", async () => {
    const { wrapper, formData } = mountForm(LongForm, { initialValue: {} });
    await nextTick();
    const seq = fieldOf(wrapper, "Sequence").find<HTMLInputElement>("input");
    expect([seq.attributes("type"), seq.attributes("inputmode")]).toEqual(["text", undefined]);
    await seq.setValue(BIG);
    expect(formData.value.seq).toBe(BIG);
    const amount = fieldOf(wrapper, "Amount").find<HTMLInputElement>("input");
    await amount.setValue("12");
    await amount.setValue("");
    expect("amount" in formData.value && formData.value.amount !== undefined).toBe(false);
    expect((wrapper.vm as unknown as { submit: () => unknown }).submit()).toEqual({
      ok: true,
      data: { seq: BIG },
    });
  });

  // WHY: an edit form round trip — the loaded text shows as is, an emptied long clears to null.
  it("edit: shows the stored text, patches the new text, clears to null", async () => {
    const { wrapper, formData } = mountForm(LongForm, {
      initialValue: { seq: "9007199254740993", amount: BIG },
      defOptions: { mode: "edit" },
      trackChanges: true,
    });
    await nextTick();
    const seq = fieldOf(wrapper, "Sequence").find<HTMLInputElement>("input");
    expect(seq.element.value).toBe("9007199254740993");
    await seq.setValue("9007199254740995");
    await fieldOf(wrapper, "Amount").find<HTMLInputElement>("input").setValue("");
    expect(formData.value.amount).toBeNull();
    const vm = wrapper.vm as unknown as { getPatch: () => unknown };
    expect(vm.getPatch()).toEqual({ seq: "9007199254740995", amount: null });
  });

  // WHY: the field validator checks canonical integer text on blur.
  it("a fraction is an error", async () => {
    const { wrapper } = mountForm(LongForm, { initialValue: {} });
    await nextTick();
    const seq = fieldOf(wrapper, "Sequence").find<HTMLInputElement>("input");
    await seq.setValue("1.5");
    await seq.trigger("blur");
    await nextTick();
    expect(fieldOf(wrapper, "Sequence").find(".as-error-slot").text()).not.toBe("");
  });
});
