import { describe, expect, it } from "vitest";
import { SwitchedUnions } from "./fixtures/switched-unions.as";
import { renderForm } from "./form-helpers";
import { settle } from "./helpers";

async function form() {
  const { container } = await renderForm(SwitchedUnions);
  /** The menu button of the union `at`, which is another element once its variant is another. */
  const button = (at: number) =>
    container.querySelectorAll<HTMLElement>(".as-variant-trigger")[at]!;
  async function open(at: number) {
    button(at).focus();
    button(at).click();
    await settle();
    return [...container.querySelectorAll<HTMLElement>(".as-dropdown-item")];
  }
  return {
    button,
    open,
    pick: async (at: number, variant: string) => {
      const item = (await open(at)).find((i) => i.textContent.includes(variant))!;
      item.focus();
      item.click();
      await settle();
    },
  };
}

// WHY: the menu went with the variant it was in, and the focus was on `<body>`.
describe("the focus after a union is switched to another variant", () => {
  it("is in the first input of the new one", async () => {
    const { pick } = await form();
    await pick(1, "Number");
    expect(document.activeElement).toMatchObject({ name: "amount", type: "number" });
    await pick(0, "Consent");
    await pick(0, "Mail");
    expect(document.activeElement).toMatchObject({ name: "address" });
  });

  it("is on the button of the menu when there is none, or the variant stays", async () => {
    const { pick, button } = await form();
    await pick(0, "Consent");
    expect(document.activeElement).toBe(button(0));
    await pick(0, "Consent");
    expect(document.activeElement).toBe(button(0));
  });

  it("is on the button after Escape", async () => {
    const { open, button } = await form();
    (await open(1))[0]!.focus();
    document.activeElement!.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    await settle();
    expect(document.activeElement).toBe(button(1));
  });
});
