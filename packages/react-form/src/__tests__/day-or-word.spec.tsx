import { describe, expect, it } from "vitest";
import { AsForm, createAsFormDef } from "../index";
import { DayOrWordForm, OwnWordForm } from "./fixtures/day-or-word.as";
import { renderForm, types } from "./form-helpers";
import { button, click, field, render, section, settle } from "./helpers";

const UNSET = "[aria-label='Unset value']";

const trigger = (root: ParentNode) => root.querySelector<HTMLButtonElement>(".as-variant-trigger")!;

async function open(root: ParentNode) {
  await click(trigger(root));
  return [...root.querySelectorAll<HTMLElement>(".as-dropdown-item")];
}

async function pick(root: ParentNode, name: string) {
  const item = (await open(root)).find((one) => one.textContent.includes(name))!;
  item.focus();
  await click(item);
  await settle();
}

/** What a screen reader calls the element: the texts `aria-labelledby` names. */
const nameOf = (element: Element) =>
  element
    .getAttribute("aria-labelledby")!
    .split(" ")
    .map((id) => document.getElementById(id)!.textContent.trim())
    .join(" ");

describe("a day or a word", () => {
  it("the word is chosen, not typed: no input, and the button of the menu is the control", async () => {
    const { container, data } = await renderForm(DayOrWordForm, { delivery: "2026-05-01" });
    const delivery = () => field(container, "Delivery");
    const items = await open(delivery());
    expect(items.map((one) => one.textContent)).toEqual(["1. Date", "2. Not yet"]);
    await click(trigger(delivery()));

    await pick(delivery(), "Not yet");
    expect(data.delivery).toBe("not_yet");
    expect(delivery().querySelector("input, .as-field-input-row")).toBeNull();
    expect(trigger(delivery()).textContent).toBe("Not yet");
    expect(nameOf(trigger(delivery()))).toBe("Delivery Not yet");
    expect(document.activeElement).toBe(trigger(delivery()));

    await pick(delivery(), "Date");
    expect(data.delivery).toBe("2026-05-01");
    expect(document.activeElement).toMatchObject({ type: "date", value: "2026-05-01" });
  });

  it("a stored word shows as chosen, also one that arrives later", async () => {
    const { container, data } = await renderForm(DayOrWordForm, {
      delivery: "not_yet",
      payment: "never",
    });
    const payment = () => field(container, "Payment");
    expect(trigger(field(container, "Delivery")).textContent).toBe("Not yet");
    expect(trigger(payment()).textContent).toBe("Free of charge");
    data.payment = "2026-05-01";
    await settle();
    expect(payment().querySelector("input")!.value).toBe("2026-05-01");
    data.payment = "not_yet";
    await settle();
    expect(trigger(payment()).textContent).toBe("Not yet");
  });

  it("only the day is marked as required", async () => {
    const { container } = await renderForm(DayOrWordForm, { delivery: "2026-05-01" });
    expect([...field(container, "Delivery").classList]).toContain("required");
    await pick(field(container, "Delivery"), "Not yet");
    expect([...field(container, "Delivery").classList]).not.toContain("required");
  });

  it("an optional one is added and taken away", async () => {
    const { container, data } = await renderForm(DayOrWordForm, { delivery: "not_yet" });
    await click(button(container, "Add Payment"));
    await click(button(container, "3. Free of charge"));
    await settle();
    expect(data.payment).toBe("never");
    const payment = field(container, "Payment");
    expect(document.activeElement).toBe(trigger(payment));
    await click(payment.querySelector(UNSET));
    await settle();
    expect(data.payment).toBeUndefined();
    expect(document.activeElement).toBe(button(container, "Add Payment"));
  });

  it("the rows of a list", async () => {
    const { container, data } = await renderForm(DayOrWordForm, {
      delivery: "not_yet",
      reminders: ["not_yet", "2026-05-01"],
    });
    const rows = [...section(container, "Reminders").querySelectorAll(".as-default-field")];
    expect(rows.map((row) => !!row.querySelector("input"))).toEqual([false, true]);
    await pick(rows[1]!, "Not yet");
    expect(data.reminders).toEqual(["not_yet", "not_yet"]);
  });

  it("names its error", async () => {
    const { container } = await renderForm(
      DayOrWordForm,
      { delivery: "not_yet" },
      { errors: { delivery: "Say a day" } },
    );
    const described = trigger(field(container, "Delivery"));
    expect(described.getAttribute("aria-invalid")).toBe("true");
    const texts = described
      .getAttribute("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent);
    expect(texts).toContain("Say a day");
  });

  it("read-only or disabled, it shows the word and cannot be switched or unset", async () => {
    const { container } = await renderForm(DayOrWordForm, {
      delivery: "not_yet",
      closed: "not_yet",
      sent: "not_yet",
    });
    for (const label of ["Closed", "Sent"]) {
      const one = field(container, label);
      expect(trigger(one).textContent).toBe("Not yet");
      expect(trigger(one).disabled).toBe(true);
      expect(one.querySelector(UNSET)).toBeNull();
    }
  });

  it("a component its type names is shown", async () => {
    const { def, formData } = createAsFormDef(OwnWordForm);
    (formData as { value: unknown }).value = { delivery: "waiting" };
    const { container } = await render(
      <AsForm
        def={def}
        formData={formData}
        types={types}
        components={{ Waiting: () => <b>Please wait</b> }}
      />,
    );
    expect(container.querySelector("b")!.textContent).toBe("Please wait");
  });
});
