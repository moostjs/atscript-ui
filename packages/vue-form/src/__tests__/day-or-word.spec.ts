import { flushPromises, type DOMWrapper } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import { DayOrWordForm, OwnWordForm } from "./fixtures/day-or-word.as";
import { fieldOf, mountForm, sectionOf } from "./helpers";

let unmount: (() => void) | undefined;
afterEach(() => unmount?.());

function form(initialValue: Record<string, unknown>, opts: Parameters<typeof mountForm>[1] = {}) {
  const mounted = mountForm(DayOrWordForm, {
    initialValue,
    attachTo: document.body,
    ...opts,
  });
  unmount = () => mounted.wrapper.unmount();
  return mounted;
}

const UNSET = "[aria-label='Unset value']";

const trigger = (field: DOMWrapper<Element>) =>
  field.find<HTMLButtonElement>(".as-variant-trigger");

async function open(field: DOMWrapper<Element>) {
  await trigger(field).trigger("click");
  return field.findAll<HTMLButtonElement>(".as-dropdown-item");
}

async function pick(field: DOMWrapper<Element>, name: string) {
  const item = (await open(field)).find((one) => one.text().includes(name))!;
  item.element.focus();
  await item.trigger("click");
  await flushPromises();
}

/** What a screen reader calls the element: the texts `aria-labelledby` names. */
const nameOf = (element: Element) =>
  element
    .getAttribute("aria-labelledby")!
    .split(" ")
    .map((id) => document.getElementById(id)!.textContent!.trim())
    .join(" ");

describe("a day or a word", () => {
  it("the word is chosen, not typed: no input, and the button of the menu is the control", async () => {
    const { wrapper, formData } = form({ delivery: "2026-05-01" });
    const delivery = () => fieldOf(wrapper, "Delivery");
    expect((await open(delivery())).map((one) => one.text())).toEqual(["1. Date", "2. Not yet"]);
    await trigger(delivery()).trigger("click");

    await pick(delivery(), "Not yet");
    expect(formData.value.delivery).toBe("not_yet");
    expect(delivery().findAll("input, .as-field-input-row")).toEqual([]);
    expect(trigger(delivery()).text()).toBe("Not yet");
    expect(nameOf(trigger(delivery()).element)).toBe("Delivery Not yet");
    expect(document.activeElement).toBe(trigger(delivery()).element);

    await pick(delivery(), "Date");
    expect(formData.value.delivery).toBe("2026-05-01");
    expect(document.activeElement).toMatchObject({ type: "date", value: "2026-05-01" });
  });

  it("a stored word shows as chosen, also one that arrives later", async () => {
    const { wrapper, formData } = form({ delivery: "not_yet", payment: "never" });
    expect(trigger(fieldOf(wrapper, "Delivery")).text()).toBe("Not yet");
    expect(trigger(fieldOf(wrapper, "Payment")).text()).toBe("Free of charge");
    formData.value.payment = "2026-05-01";
    await flushPromises();
    expect(fieldOf(wrapper, "Payment").find("input").element.value).toBe("2026-05-01");
    formData.value.payment = "not_yet";
    await flushPromises();
    expect(trigger(fieldOf(wrapper, "Payment")).text()).toBe("Not yet");
  });

  it("only the day is marked as required", async () => {
    const { wrapper } = form({ delivery: "2026-05-01" });
    expect(fieldOf(wrapper, "Delivery").classes()).toContain("required");
    await pick(fieldOf(wrapper, "Delivery"), "Not yet");
    expect(fieldOf(wrapper, "Delivery").classes()).not.toContain("required");
  });

  it("an optional one is added and taken away", async () => {
    const { wrapper, formData } = form({ delivery: "not_yet" });
    await wrapper.find(".as-object-empty-add").trigger("click");
    const word = wrapper.findAll(".as-dropdown-item").find((one) => one.text().includes("Free"))!;
    await word.trigger("click");
    await flushPromises();
    expect(formData.value.payment).toBe("never");
    const payment = fieldOf(wrapper, "Payment");
    expect(document.activeElement).toBe(trigger(payment).element);
    await payment.find(UNSET).trigger("click");
    await flushPromises();
    expect(formData.value.payment).toBeUndefined();
    const add = wrapper.find(".as-object-empty-add");
    expect(add.text()).toBe("Add Payment");
    expect(document.activeElement).toBe(add.element);
  });

  it("the rows of a list", async () => {
    const { wrapper, formData } = form({
      delivery: "not_yet",
      reminders: ["not_yet", "2026-05-01"],
    });
    const rows = sectionOf(wrapper, "Reminders").findAll(".as-default-field");
    expect(rows.map((row) => row.find("input").exists())).toEqual([false, true]);
    await pick(rows[1]!, "Not yet");
    expect(formData.value.reminders).toEqual(["not_yet", "not_yet"]);
  });

  it("names its error", () => {
    const { wrapper } = form({ delivery: "not_yet" }, { errors: { delivery: "Say a day" } });
    const button = trigger(fieldOf(wrapper, "Delivery"));
    expect(button.attributes("aria-invalid")).toBe("true");
    const described = button.attributes("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent?.trim())).toContain(
      "Say a day",
    );
  });

  it("read-only or disabled, it shows the word and cannot be switched or unset", () => {
    const { wrapper } = form({ delivery: "not_yet", closed: "not_yet", sent: "not_yet" });
    for (const label of ["Closed", "Sent"]) {
      const field = fieldOf(wrapper, label);
      expect(trigger(field).text()).toBe("Not yet");
      expect(trigger(field).element.disabled).toBe(true);
      expect(field.find(UNSET).exists()).toBe(false);
    }
  });

  it("a component its type names is shown", () => {
    const Waiting = defineComponent({ inheritAttrs: false, render: () => h("b", "Please wait") });
    const { wrapper } = mountForm(OwnWordForm, {
      initialValue: { delivery: "waiting" },
      components: { Waiting },
    });
    expect(wrapper.find("b").text()).toBe("Please wait");
  });
});
