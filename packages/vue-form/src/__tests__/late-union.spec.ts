import { deepClone } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { flushPromises, mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { h, nextTick, reactive, toRaw } from "vue";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { createAsFormDef } from "@atscript/ui-core/form";
import { createDefaultTypes } from "../composables/create-default-types";
import { PaymentForm } from "./fixtures/late-union-forms.as";
import { pickVariant } from "./helpers";

installDynamicResolver();

const RECORD = () => ({
  title: "A",
  payment: { cash: 20 } as Record<string, unknown>,
  amount: 5 as unknown,
  rows: [{ cash: 1 }, { card: "x" }] as Record<string, unknown>[],
  refund: { via: { cash: 7 } } as Record<string, unknown>,
});

const mountPayment = (trackChanges: boolean, initialValue?: unknown) => {
  const { def, formData: made } = createAsFormDef(PaymentForm);
  if (initialValue) made.value = initialValue as typeof made.value;
  const formData = reactive(made) as { value: Record<string, any> };
  const types = createDefaultTypes();
  const onSubmit = vi.fn();
  let exposed: AsFormExposed;
  const ref = (form: unknown) => (exposed = form as AsFormExposed);
  const wrapper = mount(() => h(AsForm, { ref, def, formData, types, trackChanges, onSubmit }));
  const names = () =>
    wrapper
      .findAll<HTMLInputElement>("input[name]")
      .map((input) => input.element.name)
      .filter((name) => name !== "title" && !name.endsWith("Fee"));
  const input = (name: string, index = 0) =>
    wrapper.findAll<HTMLInputElement>(`input[name=${name}]`)[index]!;
  return { wrapper, formData, onSubmit, names, input, tracker: () => exposed };
};

describe.each([false, true])("data that arrives after the form (trackChanges: %s)", (tracked) => {
  // WHY: the variant was detected once, when the union mounted, so a loaded cash payment showed an
  // empty "Card" field, and the card's computed fee was submitted.
  it("shows and submits the variant it has", async () => {
    const { wrapper, formData, onSubmit, names, input } = mountPayment(tracked);
    const title = input("title").element;
    formData.value = RECORD();
    await flushPromises();
    expect(names()).toEqual(["cash", "amount", "cash", "card", "cash"]);
    expect(input("cash").element.value).toBe("20");
    // What did not change is the same input.
    expect(input("title").element).toBe(title);
    await wrapper.find("form").trigger("submit");
    const data = onSubmit.mock.calls[0]![0];
    expect(data.payment).toEqual({ cash: 20, cashFee: "cash fee A" });
    expect(data.rows).toEqual([
      { cash: 1, cashFee: "cash fee A" },
      { card: "x", cardFee: "card fee A" },
    ]);
    expect(data.refund).toEqual({ via: { cash: 7, cashFee: "cash fee A" } });
  });

  // WHY: a row with a column the model has not, or with a text still empty, opened as the first
  // variant, and a save could lose what it holds.
  it("shows the variant that fits best for a record none takes as it is", async () => {
    const { formData, names, input } = mountPayment(tracked);
    formData.value = { ...RECORD(), payment: { cash: 20, legacy: "k" }, rows: [{ card: "" }] };
    await flushPromises();
    expect(names()).toEqual(["cash", "amount", "card", "cash"]);
    expect(input("cash").element.value).toBe("20");
    expect(formData.value.payment.legacy).toBe("k");
  });

  it("and is replaced, as a whole or in a part", async () => {
    const { formData, names } = mountPayment(tracked, RECORD());
    formData.value = {
      ...RECORD(),
      payment: { card: "1" },
      rows: [{ card: "x" }, { cash: 1 }],
      refund: { reason: "late" },
    };
    await flushPromises();
    expect(names()).toEqual(["card", "amount", "card", "cash", "reason"]);
    formData.value.payment = { cash: 3 };
    formData.value.rows[0] = { cash: 4 };
    formData.value.refund = { via: { card: "z" } };
    await flushPromises();
    expect(names()).toEqual(["cash", "amount", "cash", "cash", "card"]);
  });

  it("and brings another variant leaves nothing of the last record to switch back to", async () => {
    const { wrapper, formData } = mountPayment(tracked, RECORD());
    await pickVariant(wrapper, "Card payment");
    expect(formData.value.payment.cash).toBeUndefined();
    formData.value = { ...RECORD(), payment: { card: "other" } };
    await flushPromises();
    await pickVariant(wrapper, "Cash payment");
    expect(formData.value.payment.cash).not.toBe(20);
  });
});

describe("what the user does", () => {
  it("in a variant just chosen, or with a loaded one made invalid, does not flip it back", async () => {
    const { wrapper, formData, names, input } = mountPayment(false, {
      ...RECORD(),
      payment: { card: "1" },
    });
    await pickVariant(wrapper, "Cash payment");
    expect(names()[0]).toBe("cash");
    await input("cash").setValue("5");
    await input("cash").setValue("");
    await input("cash").trigger("blur");
    await flushPromises();
    expect(names()[0]).toBe("cash");
    // A row loaded as cash and emptied, then moved up.
    const row = input("cash", 1);
    await row.setValue("");
    await row.trigger("blur");
    formData.value.rows.splice(0, 0, { card: "new" });
    await flushPromises();
    expect(names().slice(2, 5)).toEqual(["card", "cash", "card"]);
  });

  it("and a copy of the data does not flip it back either", async () => {
    const { wrapper, formData, names, input, tracker } = mountPayment(true, {
      ...RECORD(),
      payment: { card: "1" },
    });
    await pickVariant(wrapper, "Cash payment");
    await input("cash").setValue("5");
    await input("cash").setValue("");
    formData.value = deepClone(formData.value, toRaw);
    await flushPromises();
    expect(names()[0]).toBe("cash");
    tracker().rebaseOnto({ value: { ...RECORD(), payment: { card: "1" }, title: "B" } });
    await flushPromises();
    expect(names()[0]).toBe("cash");
    expect(formData.value.title).toBe("B");
    expect(formData.value.payment).not.toHaveProperty("card");
  });

  it("switches a union of plain values, also between two empty ones, and types into it", async () => {
    const { wrapper, formData } = mountPayment(false, { ...RECORD(), amount: "" });
    const amount = () => wrapper.find<HTMLInputElement>("input[name=amount]");
    const field = () =>
      wrapper.findAll(".as-default-field").find((f) => f.find("input[name=amount]").exists())!;
    expect(amount().attributes("inputmode")).not.toBe("decimal");
    await pickVariant(field(), "Number");
    await amount().setValue("12");
    expect(formData.value.amount).toBe(12);
    await amount().setValue("");
    await amount().trigger("blur");
    await nextTick();
    await amount().setValue("7");
    expect(formData.value.amount).toBe(7);
    formData.value.amount = "text";
    await nextTick();
    expect(amount().element.value).toBe("text");
    await amount().setValue("8");
    expect(formData.value.amount).toBe("8");
  });
});
