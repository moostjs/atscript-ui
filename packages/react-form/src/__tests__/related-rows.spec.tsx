import { reactive } from "@atscript/ui-core/reactivity";
import { describe, expect, it } from "vitest";
import {
  AsForm,
  createAsFormDef,
  useAsForm,
  useAsVisibleFields,
  type AsFormHandle,
} from "../index";
import { BilledOrder, RelatedOrder } from "./fixtures/related-rows.as";
import { types } from "./form-helpers";
import { render, settle } from "./helpers";

const jar = { id: 1, orderId: 5, product: "Jar" };
const lid = { id: 2, orderId: 5, product: "Lid" };

/** The edit form of a loaded order, and the patch it would save. */
async function edit(loaded: Record<string, unknown>) {
  const { def, formData } = createAsFormDef(RelatedOrder, undefined, { mode: "edit" });
  (formData as { value: unknown }).value = { id: 5, note: "a", version: 1, ...loaded };
  let form!: AsFormHandle<any>;
  function Page({ onForm }: { onForm: (own: AsFormHandle<any>) => void }) {
    const own = useAsForm<any>({ def, formData: formData as any, trackChanges: true });
    onForm(own);
    return <AsForm form={own} types={types} />;
  }
  const { container } = await render(<Page onForm={(own) => void (form = own)} />);
  return {
    data: (reactive(formData) as { value: any }).value,
    getPatch: () => form.getPatch(),
    add: async (product: string) => {
      const buttons = [...container.querySelectorAll("button")];
      buttons.find((button) => /^\W*Add /.test(button.textContent))!.click();
      await settle();
      const input = [...container.querySelectorAll<HTMLInputElement>('input[type="text"]')].at(-1)!;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(
        input,
        product,
      );
      input.dispatchEvent(new Event("input", { bubbles: true }));
      await settle();
    },
  };
}

describe("lines of an order, the rows of another table", () => {
  // WHY: the patch was `{ $replace: [the new line] }`, and the server deleted the stored lines.
  it("not loaded: the added line is inserted, none is replaced", async () => {
    const form = await edit({});
    await form.add("Pot");
    expect(form.getPatch()).toEqual({
      lines: { $insert: [{ product: "Pot" }] },
      $cas: { version: 1 },
    });
  });

  it("loaded: only what was done to them", async () => {
    const form = await edit({ lines: [jar, lid] });
    await form.add("Pot");
    form.data.lines[0].product = "Jug";
    form.data.lines.splice(1, 1);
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
  async function open(mode: "create" | "edit", order: Record<string, unknown>) {
    const { def, formData } = createAsFormDef(BilledOrder, undefined, { mode });
    (formData as { value: unknown }).value = { id: 5, note: "a", ...order };
    const { container } = await render(
      <AsForm def={def} formData={formData as any} types={types} />,
    );
    return {
      container,
      data: reactive(formData) as { value: any },
      inputs: () => [...container.querySelectorAll<HTMLInputElement>('input[type="text"]')],
      buttons: () =>
        [...container.querySelectorAll("button")].map(
          (button) => button.getAttribute("aria-label") ?? button.textContent,
        ),
    };
  }
  const ann = { id: 1, name: "Ann" };

  it("a stored order: its customer is edited, not removed", async () => {
    const { buttons, inputs } = await open("edit", { customer: { ...ann } });
    expect(buttons()).not.toContain("Unset Customer");
    expect(inputs().map((input) => [input.value, input.readOnly])).toEqual([
      ["Ann", false],
      ["a", false],
    ]);
  });

  it("a stored order without one: Not set, and nothing to add; it shows once it is loaded", async () => {
    const { container, buttons, inputs, data } = await open("edit", {});
    expect(buttons().join()).not.toContain("Customer");
    expect(container.textContent).toContain("Customer");
    expect(container.querySelector(".as-no-data")!.hasAttribute("role")).toBe(false);
    expect(inputs()).toHaveLength(1);

    data.value = { id: 6, note: "b", customer: { ...ann } };
    await settle();
    expect(container.querySelector(".as-no-data")).toBeNull();
    expect(inputs()).toHaveLength(2);
  });

  it("a stored order whose customer was not loaded: nothing shows, until the key is empty", async () => {
    const { container, buttons, inputs, data } = await open("edit", { customerId: 1 });
    const shell = () =>
      container.querySelector(".as-no-data")!.closest<HTMLElement>(".as-default-field")!;
    expect(shell().style.display).toBe("none");
    expect(buttons().join()).not.toContain("Customer");

    data.value.customerId = undefined;
    await settle();
    expect(shell().style.display).toBe("");
    data.value = { id: 6, note: "b", customerId: 1, customer: { ...ann } };
    await settle();
    expect(inputs()).toHaveLength(2);
    expect(container.querySelector("details")!.style.display).toBe("");
  });

  // WHY: a layout of the app's own would keep a place for it, and the server's error would be lost.
  it("not loaded, it is no visible field, and an error at it shows in the banner", async () => {
    const shown = async (order: Record<string, unknown>) => {
      const { def, formData } = createAsFormDef(BilledOrder, undefined, { mode: "edit" });
      (formData as { value: unknown }).value = { id: 5, note: "a", ...order };
      const Visible = () => (
        <i>
          {useAsVisibleFields(def.fields)
            .map(({ path }) => path)
            .join()}
        </i>
      );
      const { container } = await render(
        <AsForm
          def={def}
          formData={formData as any}
          types={types}
          errors={{ customer: "Blocked" }}
          renderBefore={() => <Visible />}
        />,
      );
      await settle();
      return [
        container.querySelector("i")!.textContent,
        [...container.querySelectorAll(".as-form-error-list li")].map((line) => line.textContent),
      ];
    };
    expect(await shown({ customerId: 1 })).toEqual(["note", ["Customer: Blocked"]]);
    expect(await shown({})).toEqual(["customer,note", []]);
  });

  it("a new order: it can be added, and removed again", async () => {
    const { container, buttons, data } = await open("create", {});
    [...container.querySelectorAll("button")]
      .find((button) => button.textContent.includes("Add Customer"))!
      .click();
    await settle();
    expect(data.value.customer).toBeDefined();
    expect(buttons()).toContain("Unset Customer");
  });
});
