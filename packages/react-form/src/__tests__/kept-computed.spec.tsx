import { describe, expect, it, vi } from "vitest";
import { reactive } from "@atscript/ui-core/reactivity";
import { AsForm, createAsFormDef, useAsForm, type AsFormHandle } from "../index";
import { BillForm } from "./fixtures/kept-computed-forms.as";
import { types } from "./form-helpers";
import { click, control, render, section, settle } from "./helpers";

type Bill = Record<string, any>;

/** As a server sends it that does not store what the form computes. */
const bare = (more: Bill = {}): Bill => ({
  qty: 2,
  price: 3,
  address: { city: "Rome" },
  gift: { text: "hi" },
  lines: [{ product: "a" }, { product: "b" }],
  payment: { card: "1" },
  ...more,
});
/** The same with the computed values. */
const full = (more: Bill = {}): Bill => ({
  ...bare(),
  total: 6,
  address: { city: "Rome", zone: "zone 2" },
  gift: { text: "hi", wrap: "wrap 2" },
  lines: [
    { product: "a", code: "code 2" },
    { product: "b", code: "code 2" },
  ],
  payment: { card: "1", cardFee: "card fee 2" },
  ...more,
});

async function bill(trackChanges = true, value = bare()) {
  const { def, formData } = createAsFormDef(BillForm);
  const data = reactive(formData) as { value: Bill };
  data.value = value;
  let form!: AsFormHandle<any>;
  function Page() {
    form = useAsForm<any>({
      def,
      formData: formData as { value: any },
      trackChanges,
      defaultOpenSections: true,
    });
    return <AsForm form={form} types={types} />;
  }
  const { container } = await render(<Page />);
  await settle();
  const submitted = async () => {
    const result = form.submit();
    await settle();
    return result.ok ? result.data : result.errors;
  };
  return { container, formData: data, form, submitted };
}
async function pickVariant(root: Element, label: string) {
  const shell = section(root, "Payment");
  await click(shell.querySelector(".as-variant-trigger"));
  await vi.waitFor(() => {
    const items = [...shell.querySelectorAll(".as-dropdown-item")];
    return click(items.find((item) => item.textContent!.includes(label)));
  });
}

type Rendered = Awaited<ReturnType<typeof bill>>;

// WHY: a computed value that came out the same was not written again, and a save went without it.
describe("a computed value the data lost is written again, though it comes out the same", () => {
  const cases: [string, (at: Rendered) => unknown, Bill][] = [
    ["another record", (b) => (b.formData.value = bare({ note: "2nd" })), full({ note: "2nd" })],
    ["undefined written to it", (b) => (b.formData.value.total = undefined), full()],
    ["null written to it", (b) => (b.formData.value.total = null), full()],
    ["its key taken out", (b) => delete b.formData.value.total, full()],
    [
      "a patch of the server's",
      (b) => Object.assign(b.formData.value, { note: "new", total: undefined }),
      full({ note: "new" }),
    ],
    [
      "a nested object",
      (b) => (b.formData.value.address = { city: "Oslo" }),
      full({ address: { city: "Oslo", zone: "zone 2" } }),
    ],
    [
      "a nested object the data has to have",
      (b) => (b.formData.value.address = undefined),
      full({ address: { zone: "zone 2" } }),
    ],
    [
      "an optional object",
      (b) => (b.formData.value.gift = { text: "yo" }),
      full({ gift: { text: "yo", wrap: "wrap 2" } }),
    ],
    [
      "an optional object off and on at once",
      (b) => {
        b.formData.value.gift = undefined;
        b.formData.value.gift = {};
      },
      full({ gift: { wrap: "wrap 2" } }),
    ],
    [
      "an optional object off and on",
      async (b) => {
        b.formData.value.gift = undefined;
        await settle();
        b.formData.value.gift = {};
      },
      full({ gift: { wrap: "wrap 2" } }),
    ],
    [
      "a row",
      (b) => (b.formData.value.lines[1] = { product: "c" }),
      full({
        lines: [
          { product: "a", code: "code 2" },
          { product: "c", code: "code 2" },
        ],
      }),
    ],
    [
      "rows in another order",
      (b) => (b.formData.value.lines = [{ product: "b" }, { product: "a" }]),
      full({
        lines: [
          { product: "b", code: "code 2" },
          { product: "a", code: "code 2" },
        ],
      }),
    ],
    [
      "the same variant of a union",
      (b) => (b.formData.value.payment = { card: "2" }),
      full({ payment: { card: "2", cardFee: "card fee 2" } }),
    ],
    [
      "a revert",
      async (b) => {
        b.formData.value.note = "x";
        await b.form.revert();
      },
      full(),
    ],
    ["rebaseOnto", (b) => b.form.rebaseOnto(bare({ note: "2nd" })), full({ note: "2nd" })],
    ["rebase", (b) => b.form.rebase(), full()],
  ];
  it.each(cases)("%s", async (_name, act, expected) => {
    const at = await bill();
    expect(at.formData.value).toEqual(full());
    await act(at);
    await settle();
    expect(at.formData.value).toEqual(expected);
    expect(await at.submitted()).toEqual(expected);
  });

  // WHY: an empty number makes a sum `NaN`, which showed as such and was sent as `null`.
  it("a reset, whose numbers are empty: no total until they are there", async () => {
    const { formData, container, form } = await bill();
    await form.reset();
    await settle();
    expect(formData.value).toEqual({
      discount: "none",
      address: { zone: "zone undefined" },
      lines: [],
      payment: { card: "", cardFee: "card fee undefined" },
    });
    expect(control(container, "Total").value).toBe("");
    Object.assign(formData.value, { qty: 2, price: 4 });
    await settle();
    expect(control(container, "Total").value).toBe("8");
    formData.value.qty = undefined;
    await settle();
    expect(formData.value.total).toBeUndefined();
  });

  it.each([true, false])(
    "with trackChanges %s, the submit of the next record has it",
    async (on) => {
      const { formData, container, submitted, form } = await bill(on);
      formData.value = bare({ note: "2nd" });
      await settle();
      expect(control(container, "Total").value).toBe("6");
      expect(await submitted()).toEqual(full({ note: "2nd" }));
      // A save has to send what the record came without.
      expect(form.getState().isDirty).toBe(on);
      if (on) expect(form.getPatch()).toMatchObject({ total: 6 });
    },
  );
});

describe("a computed value is not written where it does not belong", () => {
  const cases: [string, (at: Rendered) => unknown, Bill][] = [
    [
      "an optional object the app switches off",
      (b) => (b.formData.value.gift = undefined),
      full({ gift: undefined }),
    ],
    ["one it sets to null", (b) => (b.formData.value.gift = null), full({ gift: null })],
    [
      "a record without the optional object",
      (b) => (b.formData.value = bare({ gift: undefined })),
      full({ gift: undefined }),
    ],
    ["rows that are gone", (b) => (b.formData.value.lines = []), full({ lines: [] })],
    [
      "a row that is gone",
      (b) => b.formData.value.lines.splice(0, 1),
      full({ lines: [{ product: "b", code: "code 2" }] }),
    ],
    [
      "another variant of a union",
      (b) => (b.formData.value.payment = { cash: 5 }),
      full({ payment: { cash: 5, cashFee: "cash fee 2" } }),
    ],
    [
      "a field that is not read-only now",
      (b) => (b.formData.value = bare({ discount: "5%" })),
      full({ discount: "5%" }),
    ],
    ["one that is empty", (b) => (b.formData.value = bare()), full()],
    ["a value the app wrote itself", (b) => (b.formData.value.total = 7), full({ total: 7 })],
  ];
  it.each(cases)("%s", async (_name, act, expected) => {
    const at = await bill();
    await act(at);
    await settle();
    expect(at.formData.value).toEqual(expected);
  });

  it("the user removes a row, switches the variant there and back, and the optional object off", async () => {
    const { container, formData } = await bill();
    await pickVariant(container, "Cash payment");
    await vi.waitFor(() => expect(formData.value.payment).toEqual({ cashFee: "cash fee 2" }));
    await pickVariant(container, "Card payment");
    await vi.waitFor(() =>
      expect(formData.value.payment).toEqual({ card: "1", cardFee: "card fee 2" }),
    );

    await click(section(container, "Gift").querySelector(".as-field-remove-btn"));
    await vi.waitFor(() => expect(formData.value.gift).toBeUndefined());
    await vi.waitFor(() => click(container.querySelector(".as-object-empty-add")));
    await vi.waitFor(() => expect(formData.value.gift).toEqual({ wrap: "wrap 2" }));
    await click(section(container, "Lines").querySelector(".as-field-remove-btn"));
    await vi.waitFor(() =>
      expect(formData.value.lines).toEqual([{ product: "b", code: "code 2" }]),
    );
  });

  it("it is computed once the field is read-only, and again when that value is lost", async () => {
    const { formData } = await bill();
    formData.value.locked = true;
    await settle();
    expect(formData.value.discount).toBe("none");
    formData.value = bare({ locked: true, discount: "5%" });
    await settle();
    expect(formData.value.discount).toBe("none");
  });
});
