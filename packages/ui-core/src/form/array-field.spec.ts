import { getUiTexts, type FormArrayFieldDef } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { effect, nextTick, watch } from "vue";
import { OrderForm } from "../__tests__/fixtures/order-form.as";
import { root } from "../__tests__/form-helpers";
import { createArrayField } from "./array-field";
import { createAsFormDef } from "./create-as-form-def";
import { createFieldAccess, LEFT_ROW } from "./field-access";
import { createForm } from "./create-form";

/** The lines of an order, by product. */
function lines(...products: string[]) {
  const { def, formData } = createAsFormDef(OrderForm);
  formData.value.lines = products.map((product) => ({ product, qty: 1 }));
  const form = createForm({ def: () => def, formData: () => formData }, { texts: getUiTexts() });
  const field = def.fields.find((f) => f.path === "lines") as FormArrayFieldDef;
  const access = createFieldAccess(form.handle, root);
  const array = createArrayField(form.handle, { path: access.joinPath("lines") }, field);
  const rowFields = () => array.itemKeys.map((key) => array.rowField(key));
  const productAt = (path: string) => access.getByPath(`lines.${path}.product`);
  return { data: formData.value, array, access, rowFields, productAt };
}

describe("createArrayField, the fields of the rows", () => {
  it("a row's field is one object, and its path follows the row", () => {
    const { array, rowFields, productAt } = lines("a", "b", "c");
    const [, b, c] = rowFields();
    array.removeItem(0);
    expect(rowFields()).toEqual([b, c]);
    expect(rowFields()[0]).toBe(b);
    expect([b!.path, c!.path]).toEqual(["0", "1"]);
    expect(productAt(b!.path)).toBe("b");
  });

  it("a watch of a row that moves up never settles on another row", async () => {
    const { array, rowFields, productAt } = lines("a", "b", "c");
    const [, b] = rowFields();
    const seen: unknown[] = [];
    const stop = watch(
      () => productAt(b!.path),
      (product) => seen.push(product),
    );
    array.removeItem(0);
    await nextTick();
    stop();
    expect(seen).toEqual([]);
  });

  it("a row that left is nowhere: nothing is read or written there", () => {
    const { data, array, access, rowFields, productAt } = lines("a", "b");
    const [, b] = rowFields();
    array.removeItem(1);
    expect(b!.path).toBe(LEFT_ROW);
    expect(productAt(b!.path)).toBeUndefined();
    access.setByPath(`lines.${b!.path}.product`, "x");
    expect(data.lines).toEqual([{ product: "a", qty: 1 }]);
    expect(Object.keys(data.lines)).toEqual(["0"]);
  });

  // WHY: the array took itself for changing ever after, and showed no row that came later.
  it("the keys follow later rows also when a follower of the rows threw at a removal", () => {
    const { data, array } = lines("a");
    const stop = array.start({ sync: true });
    const stopApp = effect(() => {
      if (data.lines.length === 0) throw new Error("There is no first line.");
    });
    expect(() => array.removeItem(0)).toThrow("There is no first line.");
    stopApp.effect.stop();
    expect(data.lines).toEqual([]);
    data.lines = [
      { product: "x", qty: 1 },
      { product: "y", qty: 1 },
    ];
    expect(array.itemKeys).toHaveLength(2);
    stop();
  });

  it("started with `sync`, the keys follow the app's own changes at once, and ours", () => {
    const { data, array } = lines("a");
    const stop = array.start({ sync: true });
    const first = array.itemKeys[0];
    data.lines.push({ product: "b", qty: 1 });
    expect(array.itemKeys).toHaveLength(2);
    data.lines.pop();
    expect(array.itemKeys).toEqual([first]);
    array.addItem();
    const added = array.itemKeys[1];
    array.removeItem(0);
    expect(array.itemKeys).toEqual([added]);
    array.clear();
    expect(array.itemKeys).toEqual([]);
    stop();
    data.lines.push({ product: "c", qty: 1 });
    expect(array.itemKeys).toEqual([]);
  });
});
