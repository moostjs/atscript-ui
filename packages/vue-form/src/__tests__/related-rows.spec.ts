import { createFormDef } from "@atscript/ui";
import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { useAsVisibleFields } from "../composables/use-as-visible-fields";
import { BilledOrder, RelatedOrder } from "./fixtures/related-rows.as";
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

// WHY: the server refuses both: `customer: null`, and a customer that the order did not have.
describe("the customer of an order, one row of another table", () => {
  const mounted = (mode: "create" | "edit", order: Record<string, unknown>) =>
    mountForm(BilledOrder, { initialValue: { id: 5, note: "a", ...order }, defOptions: { mode } });
  const buttons = (wrapper: ReturnType<typeof mounted>["wrapper"]) =>
    wrapper.findAll("button").map((button) => button.attributes("aria-label") ?? button.text());
  const ann = { id: 1, name: "Ann" };

  it("a stored order: its customer is edited, not removed", async () => {
    const { wrapper, formData } = mounted("edit", { customer: { ...ann } });
    expect(buttons(wrapper)).not.toContain("Unset Customer");
    const name = wrapper.find('input[type="text"]');
    expect(name.attributes("readonly")).toBeUndefined();
    await name.setValue("Anna");
    expect(formData.value.customer).toEqual({ id: 1, name: "Anna" });
  });

  it("a stored order without one: Not set, and nothing to add; it shows once it is loaded", async () => {
    const { wrapper, formData } = mounted("edit", {});
    expect(buttons(wrapper).join()).not.toContain("Customer");
    expect(wrapper.text()).toContain("Customer");
    const placeholder = wrapper.find(".as-no-data");
    expect(placeholder.attributes("role")).toBeUndefined();
    expect(wrapper.findAll('input[type="text"]')).toHaveLength(1);

    formData.value = { id: 6, note: "b", customer: { ...ann } };
    await flushPromises();
    expect(wrapper.find(".as-no-data").exists()).toBe(false);
    expect(wrapper.findAll('input[type="text"]')).toHaveLength(2);
  });

  it("a stored order whose customer was not loaded: nothing shows, until the key is empty", async () => {
    const { wrapper, formData } = mounted("edit", { customerId: 1 });
    const shell = () =>
      wrapper.find(".as-no-data").element.closest<HTMLElement>(".as-default-field")!;
    expect(shell().style.display).toBe("none");
    expect(buttons(wrapper).join()).not.toContain("Customer");

    formData.value.customerId = undefined;
    await flushPromises();
    expect(shell().style.display).toBe("");
    formData.value = { id: 6, note: "b", customerId: 1, customer: { ...ann } };
    await flushPromises();
    expect(wrapper.findAll('input[type="text"]')).toHaveLength(2);
    expect(wrapper.find("details").attributes("style")).toBeUndefined();
  });

  // WHY: a layout of the app's own would keep a place for it, and the server's error would be lost.
  it("not loaded, it is no visible field, and an error at it shows in the banner", async () => {
    const { fields } = createFormDef(BilledOrder, { mode: "edit" });
    const shown = async (order: Record<string, unknown>) => {
      const { wrapper } = mountForm(BilledOrder, {
        initialValue: { id: 5, note: "a", ...order },
        defOptions: { mode: "edit" },
        errors: { customer: "Blocked" },
        slot: () =>
          h(
            defineComponent(() => {
              const visible = useAsVisibleFields(() => fields);
              return () => h("i", visible.value.map((field) => field.path).join());
            }),
          ),
      });
      await flushPromises();
      return [
        wrapper.find("i").text(),
        wrapper.findAll(".as-form-error-list li").map((line) => line.text()),
      ];
    };
    expect(await shown({ customerId: 1 })).toEqual(["note", ["Customer: Blocked"]]);
    expect(await shown({})).toEqual(["customer,note", []]);
  });

  it("a new order: it can be added, and removed again", async () => {
    const { wrapper, formData } = mounted("create", {});
    await wrapper
      .findAll("button")
      .find((button) => button.text().includes("Add Customer"))!
      .trigger("click");
    await flushPromises();
    expect(formData.value.customer).toBeDefined();
    expect(buttons(wrapper)).toContain("Unset Customer");
  });
});
