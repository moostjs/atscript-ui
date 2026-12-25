import { StrictMode, useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { AsForm, useAsFormDef } from "../index";
import { PaymentForm } from "./fixtures/late-union-forms.as";
import { renderForm, submit, types } from "./form-helpers";
import { button, click, input, render, section, settle } from "./helpers";

const RECORD = () => ({
  title: "A",
  payment: { cash: 20 } as Record<string, unknown>,
  amount: 5 as string | number | null,
  rows: [{ cash: 1 }, { card: "x" }, { cash: 3 }] as Record<string, unknown>[],
  refund: { via: { cash: 7 } } as Record<string, unknown>,
});
type PaymentRecord = ReturnType<typeof RECORD>;

/** A form whose data the page gets later: `load` hands it over, as a query does. */
async function mountPayment(trackChanges: boolean, first?: PaymentRecord) {
  let load!: (value: PaymentRecord) => void;
  const onSubmit = vi.fn<(data: any) => void>();
  function Page() {
    const [value, setValue] = useState(first);
    useEffect(() => {
      load = setValue;
    }, []);
    const { def, formData } = useAsFormDef(PaymentForm, { data: value as never });
    return <AsForm {...{ def, formData, types, trackChanges, onSubmit }} />;
  }
  const { container } = await render(
    <StrictMode>
      <Page />
    </StrictMode>,
  );
  const inputs = (name: string) => [
    ...container.querySelectorAll<HTMLInputElement>(`input[name=${name}]`),
  ];
  const names = () =>
    [...container.querySelectorAll<HTMLInputElement>("input[name]")]
      .map(({ name }) => name)
      .filter((name) => name !== "title" && !name.endsWith("Fee"));
  const last = async () => {
    await submit(container.querySelector("form")!);
    return onSubmit.mock.lastCall![0];
  };
  return {
    container,
    inputs,
    names,
    last,
    load: async (value: PaymentRecord) => {
      load(value);
      await settle();
    },
  };
}

async function pickVariant(root: Element, label: string) {
  await click(root.querySelector(".as-variant-trigger"));
  await click(
    [...root.querySelectorAll(".as-dropdown-item")].find((item) =>
      item.textContent!.includes(label),
    ),
  );
}

describe.each([false, true])("data that arrives after the form (trackChanges: %s)", (tracked) => {
  it("shows and submits the variant it has; the other fields stay", async () => {
    const { inputs, names, load, last } = await mountPayment(tracked);
    const [title] = inputs("title");
    title!.focus();
    await load(RECORD());
    expect(names()).toEqual(["cash", "amount", "cash", "card", "cash", "cash"]);
    expect(inputs("cash")[0]!.value).toBe("20");
    expect(inputs("title")[0]).toBe(title);
    expect(document.activeElement).toBe(title);
    const data = await last();
    expect(data.payment).toEqual({ cash: 20, cashFee: "cash fee A" });
    expect(data.rows).toEqual([
      { cash: 1, cashFee: "cash fee A" },
      { card: "x", cardFee: "card fee A" },
      { cash: 3, cashFee: "cash fee A" },
    ]);
    expect(data.refund).toEqual({ via: { cash: 7, cashFee: "cash fee A" } });
  });

  // WHY: a row with a column the model has not, or with a text still empty, opened as the first
  // variant, and a save could lose what it holds.
  it("shows the variant that fits best for a record none takes as it is", async () => {
    const { inputs, names, load, last } = await mountPayment(tracked);
    await load({ ...RECORD(), payment: { cash: 20, legacy: "k" }, rows: [] });
    expect(names()).toEqual(["cash", "amount", "cash"]);
    expect(inputs("cash")[0]!.value).toBe("20");
    expect((await last()).payment).toMatchObject({ cash: 20, legacy: "k" });
  });

  it("and is replaced, with nothing of the last record to switch back to", async () => {
    const { container, inputs, names, load, last } = await mountPayment(tracked, RECORD());
    await pickVariant(container, "Card payment");
    await load({
      ...RECORD(),
      payment: { card: "1" },
      rows: [{ card: "x" }],
      refund: { reason: "late" },
    });
    expect(names()).toEqual(["card", "amount", "card", "reason"]);
    await pickVariant(container, "Cash payment");
    expect(inputs("cash")[0]!.value).toBe("");
    input(inputs("cash")[0]!, "4");
    expect((await last())?.payment?.cash).toBe(4);
  });
});

// WHY: the fields of the variant that goes wrote their computed values into the new record first.
it("a record set outside of an event of React gets nothing of the last variant", async () => {
  const { data, form } = await renderForm(PaymentForm, { ...RECORD(), payment: { card: "1" } });
  setTimeout(() => {
    data.title = "B";
    data.payment = { cash: 3 };
  });
  await settle();
  await settle();
  expect(form.querySelector<HTMLInputElement>("input[name=cash]")!.value).toBe("3");
  expect(data.payment).toEqual({ cash: 3, cashFee: "cash fee B" });
});

it("a row the user made invalid keeps its variant when one above it goes", async () => {
  const { container, inputs, names } = await mountPayment(false, RECORD());
  input(inputs("cash")[2]!, "");
  await settle();
  await click(button(section(container, "Rows").querySelector("details")!, "Remove"));
  expect(names()).toEqual(["cash", "amount", "card", "cash", "cash"]);
});

it("a variant of plain values keeps its input while typed text does not fit yet", async () => {
  const { container, inputs, last } = await mountPayment(false, { ...RECORD(), amount: null });
  const field = () => inputs("amount")[0]!.closest(".as-default-field")!;
  await pickVariant(field(), "Number");
  const [number] = inputs("amount");
  for (const text of ["1", "", "12"]) {
    input(number!, text);
    await settle();
  }
  expect(inputs("amount")[0]).toBe(number);
  expect(container.contains(number!)).toBe(true);
  expect((await last()).amount).toBe(12);
});
