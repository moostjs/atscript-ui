import { reactive } from "@atscript/ui-core/reactivity";
import { describe, expect, it } from "vitest";
import { AsForm, createAsFormDef, useAsForm, type AsFormHandle } from "../index";
import { RelatedOrder } from "./fixtures/related-rows.as";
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
