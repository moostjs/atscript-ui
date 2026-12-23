import { StrictMode, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { createFormDef, deepClone } from "@atscript/ui";
import { reactive } from "@atscript/ui-core/reactivity";
import { afterEach, expect, it, vi } from "vitest";
import {
  AsForm,
  createAsFormDef,
  useAsForm,
  useAsFormDef,
  useAsFormState,
  type AsFormHandle,
} from "../index";
import { InvoiceForm, PlainInvoiceForm } from "./fixtures/invoice-form.as";
import { ThrowingForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { control, render, settle, type } from "./helpers";

afterEach(() => vi.restoreAllMocks());

const invoice = () => ({
  price: 3,
  quantity: 4,
  discount: "5%",
  lines: [{ product: "a" }, { product: "b" }],
  delivery: {},
  payment: { cash: 20, change: "" },
});

function page(options: { onChange?: () => void; trackChanges?: boolean } = {}) {
  const { def, formData } = createAsFormDef(InvoiceForm);
  const data = formData as { value: any };
  data.value = invoice();
  let form!: AsFormHandle<any>;
  const dirty: boolean[] = [];
  function Page() {
    form = useAsForm<any>({ def, formData, ...options });
    dirty.push(useAsFormState((state) => state.isDirty, form));
    return <AsForm form={form} types={types} renderAfter={({ data: d }) => <i>{d.total}</i>} />;
  }
  return { element: <Page />, data, dirty, form: () => form };
}

const SHOWN = [
  "12 EUR",
  "none below 100",
  "You pay 12 EUR",
  "Pay 12 EUR",
  "lines.1.code of 12",
  "parcel of 4",
  "change for 12",
  "<i>12 EUR</i>",
];

it("the server's HTML has the computed values, and the app's data is as it was", () => {
  const { element, data } = page();
  const before = deepClone(data);
  const html = renderToString(element);
  for (const text of SHOWN) expect(html).toContain(text);
  expect(html).toContain('value="12"');
  expect(html).not.toContain("undefined");
  expect(data).toEqual(before);
});

it("a new form has them too, whose defaults were made before there was data to read", () => {
  const { def, formData } = createAsFormDef(InvoiceForm, {});
  const html = renderToString(<AsForm def={def} formData={formData} types={types} />);
  expect(html).toContain("You pay 0 EUR");
});

it.each<[string, (node: ReactNode) => ReactNode]>([
  ["by itself", (node) => node],
  ["in StrictMode", (node) => <StrictMode>{node}</StrictMode>],
])("the browser takes the HTML over as it is, and writes the values: %s", async (_name, wrap) => {
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(wrap(page().element));
  const before = container.innerHTML;
  const mismatches: unknown[] = [];
  const { element, data } = page();
  const root = hydrateRoot(container, wrap(element), {
    onRecoverableError: (e) => mismatches.push(e),
  });
  await settle();
  await settle();
  expect(mismatches).toEqual([]);
  expect(error).not.toHaveBeenCalled();
  expect(container.innerHTML).toBe(before);
  expect(data.value).toMatchObject({
    total: "12 EUR",
    sum: 12,
    discount: "none below 100",
    lines: [{ code: "lines.0.code of 12" }, { code: "lines.1.code of 12" }],
    delivery: { parcel: "parcel of 4" },
    payment: { cash: 20, change: "change for 12" },
  });
  root.unmount();
});

it("the values are an edit of what was loaded, as a save has to send them", async () => {
  const { element, dirty, form } = page({ trackChanges: true });
  await render(element);
  expect(dirty[0]).toBe(false);
  expect(dirty.at(-1)).toBe(true);
  expect(form().getPatch()).toMatchObject({ total: "12 EUR", sum: 12 });
});

// WHY: what the form had computed by itself was reported as an edit of the user's.
it("a record without them, replaced by another, had no edits", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  let form!: AsFormHandle<any>;
  function Page({ data }: { data: object }) {
    const { def, formData } = useAsFormDef(InvoiceForm, { data: data as never, mode: "edit" });
    form = useAsForm<any>({ def, formData, trackChanges: true });
    return <AsForm form={form} types={types} />;
  }
  const { container, rerender } = await render(<Page data={invoice()} />);
  expect(form.getState().isDirty).toBe(true);
  await rerender(<Page data={{ ...invoice(), price: 5 }} />);
  expect(log).not.toHaveBeenCalled();
  expect(form.getPatch()).toMatchObject({ sum: 20 });
  expect(form.getPatch()).not.toHaveProperty("price");
  await type(control(container, "Quantity"), "6");
  await rerender(<Page data={{ ...invoice(), price: 7 }} />);
  expect(log.mock.calls.map(([message]) => message)).toEqual([
    expect.stringContaining("had edits"),
  ]);
});

it("the first change told is the user's", async () => {
  const onChange = vi.fn();
  const { element, data } = page({ onChange });
  const { container } = await render(element);
  const price = control(container, "Price");
  price.focus();
  price.blur();
  control(container, "Sum").focus();
  control(container, "Sum").blur();
  await settle();
  expect(onChange).not.toHaveBeenCalled();
  await type(price, "5");
  price.blur();
  await settle();
  expect(onChange.mock.calls.map((call) => call.slice(0, 3))).toEqual([["update", "price", 5]]);
  expect(data.value.total).toBe("20 EUR");
});

it("a field of a form without computed ones renders once", async () => {
  const { def, formData } = createAsFormDef(PlainInvoiceForm);
  const renders = vi.fn();
  const Price = ({ value }: { value?: unknown }) => {
    renders(value);
    return null;
  };
  await render(<AsForm def={def} formData={formData} types={{ ...types, number: Price }} />);
  expect(renders).toHaveBeenCalledTimes(1);
});

// WHY: the value is read while the field is made, so a function that throws took the page away.
it("one that throws is reported, and its field stays and follows the data", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const def = createFormDef(ThrowingForm);
  const formData = { value: { name: "A", city: "Bonn" } as Record<string, unknown> };
  const { container } = await render(<AsForm def={def} formData={formData} types={types} />);
  const data = reactive(formData).value;
  expect(String(log.mock.calls[0]?.[1])).toContain("reading 'city'");
  expect(control(container, "City").value).toBe("Bonn");
  data.address = { city: "Rome" };
  await settle();
  expect(data.city).toBe("Rome");
  expect(control(container, "City").value).toBe("Rome");
});
