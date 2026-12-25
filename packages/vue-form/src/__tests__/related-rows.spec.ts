import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { RelatedOrder } from "./fixtures/related-rows.as";
import { mountForm } from "./helpers";

const jar = { id: 1, orderId: 5, product: "Jar" };
const lid = { id: 2, orderId: 5, product: "Lid" };

/** The edit form of a loaded order, and the patch it would save. */
function edit(loaded: Record<string, unknown>) {
  let getPatch!: () => Record<string, unknown>;
  const mounted = mountForm(RelatedOrder, {
    initialValue: { id: 5, note: "a", version: 1, ...loaded },
    trackChanges: true,
    defOptions: { mode: "edit" },
    slot: (form) => {
      getPatch = form.getPatch;
      return [];
    },
  });
  return {
    ...mounted,
    getPatch: () => getPatch(),
    add: async (product: string) => {
      const buttons = mounted.wrapper.findAll("button");
      await buttons.find((button) => /^\W*Add /.test(button.text()))!.trigger("click");
      await flushPromises();
      await mounted.wrapper.findAll('input[type="text"]').at(-1)!.setValue(product);
    },
  };
}

describe("lines of an order, the rows of another table", () => {
  // WHY: the patch was `{ $replace: [the new line] }`, and the server deleted the stored lines.
  it("not loaded: the added line is inserted, none is replaced", async () => {
    const form = edit({});
    await form.add("Pot");
    expect(form.getPatch()).toEqual({
      lines: { $insert: [{ product: "Pot" }] },
      $cas: { version: 1 },
    });
  });

  it("loaded: only what was done to them", async () => {
    const form = edit({ lines: [jar, lid] });
    await form.add("Pot");
    form.formData.value.lines[0].product = "Jug";
    form.formData.value.lines.splice(1, 1);
    expect(form.getPatch()).toEqual({
      lines: {
        $update: [{ id: 1, product: "Jug" }],
        $insert: [{ product: "Pot" }],
        $remove: [{ id: 2 }],
      },
      $cas: { version: 1 },
    });
  });
});
