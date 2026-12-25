import { flushPromises } from "@vue/test-utils";
import { afterEach, describe, expect, it } from "vitest";
import { SwitchedUnions } from "./fixtures/switched-unions.as";
import { mountForm } from "./helpers";

let unmount: (() => void) | undefined;
afterEach(() => unmount?.());

function form() {
  const { wrapper } = mountForm(SwitchedUnions, { attachTo: document.body });
  unmount = () => wrapper.unmount();
  /** The menu button of the union `at`, which is another element once its variant is another. */
  const button = (at: number) => wrapper.findAll<HTMLElement>(".as-variant-trigger")[at]!.element;
  async function open(at: number) {
    button(at).focus();
    button(at).click();
    await flushPromises();
    return wrapper.findAll<HTMLElement>(".as-dropdown-item");
  }
  return {
    button,
    open,
    pick: async (at: number, variant: string) => {
      const items = await open(at);
      const item = items.find((i) => i.text().includes(variant))!.element;
      item.focus();
      item.click();
      await flushPromises();
    },
  };
}

// WHY: the menu went with the variant it was in, and the focus was on `<body>`.
describe("the focus after a union is switched to another variant", () => {
  it("is in the first input of the new one", async () => {
    const { pick } = form();
    await pick(1, "Number");
    expect(document.activeElement).toMatchObject({ name: "amount", type: "number" });
    await pick(0, "Consent");
    await pick(0, "Mail");
    expect(document.activeElement).toMatchObject({ name: "address" });
  });

  it("is on the button of the menu when there is none, or the variant stays", async () => {
    const { pick, button } = form();
    await pick(0, "Consent");
    expect(document.activeElement).toBe(button(0));
    await pick(0, "Consent");
    expect(document.activeElement).toBe(button(0));
  });

  it("is on the button after Escape", async () => {
    const { open, button } = form();
    (await open(1))[0]!.element.focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await flushPromises();
    expect(document.activeElement).toBe(button(1));
  });
});
