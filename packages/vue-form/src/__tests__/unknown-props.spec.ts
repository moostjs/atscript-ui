import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { StripForm } from "./fixtures/unknown-props.as";
import { mountForm } from "./helpers";

/** Valid data with one field more in every object, as an older or a newer program stored it. */
const stored = () => ({
  title: "Order",
  extra: 0,
  details: { method: "post", extra: 1, place: { city: "Rome", extra: 2 } },
  items: [
    { sku: "A1", extra: 3 },
    { sku: "B2", extra: 4 },
  ],
  pay: { card: "4242", extra: 5 },
});

// WHY: with `@expect.unknownProps 'strip'` in the model, the checks of the form took the fields it
// does not know out of its data, so they were gone from what is submitted. The server decides.
describe("fields the form does not know (`@expect.unknownProps 'strip'`)", () => {
  it("stay in the data while the user types and submits, and are submitted", async () => {
    const { wrapper, formData } = mountForm(StripForm, { initialValue: stored() });
    const type = async (name: string, text: string) => {
      const input = wrapper.find(`input[name="${name}"]`);
      await input.setValue(text);
      await input.trigger("blur");
      await flushPromises();
    };
    expect(formData.value).toEqual(stored());
    expect(wrapper.find('input[name="card"]').exists()).toBe(true);

    const wrong = stored();
    wrong.title = "";
    wrong.details.place.city = "R";
    wrong.items[0]!.sku = "A";
    wrong.pay.card = "1";
    await type("title", "");
    await type("city", "R");
    await type("sku", "A");
    await type("card", "1");
    expect(formData.value).toEqual(wrong);
    await wrapper.find("form").trigger("submit");
    expect(wrapper.emitted("submit")).toBeUndefined();
    expect(wrapper.text()).toContain("A title is required");
    expect(formData.value).toEqual(wrong);

    const right = stored();
    right.title = "New";
    right.details.place.city = "Riga";
    right.items[0]!.sku = "C3";
    right.pay.card = "5555";
    await type("title", "New");
    await type("city", "Riga");
    await type("sku", "C3");
    await type("card", "5555");
    await wrapper.find("form").trigger("submit");
    expect(wrapper.emitted("submit")).toEqual([[right]]);
    expect(formData.value).toEqual(right);
  });
});
