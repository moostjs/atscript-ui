import { describe, expect, it, vi } from "vitest";
import { StripForm } from "./fixtures/unknown-props.as";
import { renderForm, submit } from "./form-helpers";
import { settle, type as typeInto } from "./helpers";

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
    const onSubmit = vi.fn();
    const { container, form, data } = await renderForm(StripForm, stored(), { onSubmit });
    const find = (name: string) =>
      container.querySelector<HTMLInputElement>(`input[name="${name}"]`)!;
    const type = async (name: string, text: string) => {
      await typeInto(find(name), text);
      find(name).blur();
      await settle();
    };
    expect(data).toEqual(stored());
    expect(find("card")).not.toBeNull();

    const wrong = stored();
    wrong.title = "";
    wrong.details.place.city = "R";
    wrong.items[0]!.sku = "A";
    wrong.pay.card = "1";
    await type("title", "");
    await type("city", "R");
    await type("sku", "A");
    await type("card", "1");
    expect(data).toEqual(wrong);
    await submit(form);
    await settle();
    expect(onSubmit).not.toHaveBeenCalled();
    expect(container.textContent).toContain("A title is required");
    expect(data).toEqual(wrong);

    const right = stored();
    right.title = "New";
    right.details.place.city = "Riga";
    right.items[0]!.sku = "C3";
    right.pay.card = "5555";
    await type("title", "New");
    await type("city", "Riga");
    await type("sku", "C3");
    await type("card", "5555");
    await submit(form);
    await settle();
    expect(onSubmit).toHaveBeenCalledOnce();
    expect(onSubmit.mock.calls[0]![0]).toEqual(right);
    expect(data).toEqual(right);
  });
});
