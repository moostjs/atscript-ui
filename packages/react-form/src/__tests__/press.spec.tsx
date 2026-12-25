import { describe, expect, it, vi } from "vitest";
import { RelatedOrder } from "./fixtures/related-rows.as";
import { renderForm } from "./form-helpers";
import { settle } from "./helpers";

/** A press as a browser makes it: the focused field is left before the button is up. */
async function press(button: HTMLElement, whilePressed: () => void) {
  const init = { bubbles: true, cancelable: true, buttons: 1 };
  button.dispatchEvent(new PointerEvent("pointerdown", init));
  button.dispatchEvent(new MouseEvent("mousedown", init));
  (document.activeElement as HTMLElement).blur();
  await settle();
  whilePressed();
  button.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  button.click();
  await settle();
}

describe("a press that takes the focus from a field", () => {
  // WHY: the message of the empty field moved the button before the mouse was up: no click.
  it("shows the message of the field once its click comes; a submit has the data", async () => {
    const onSubmit = vi.fn();
    const { container, data } = await renderForm(RelatedOrder, undefined, { onSubmit });
    const errors = () => container.querySelectorAll(".as-error-slot[role=alert]").length;
    const products = () =>
      container.querySelectorAll<HTMLInputElement>('input[aria-required="true"]');
    const add = () =>
      [...container.querySelectorAll("button")].find((b) => /^\W*Add /.test(b.textContent))!;
    const save = () => container.querySelector<HTMLElement>("button[type=submit]")!;
    add().click();
    await settle();
    save().click();
    await settle();
    expect(errors()).toBe(1);
    add().click();
    await settle();
    expect([products().length, errors()]).toEqual([2, 1]);

    products()[1]!.focus();
    await press(add(), () => expect(errors()).toBe(1));
    expect([products().length, errors()]).toEqual([3, 2]);

    for (const line of data.lines) line.product = "Jar";
    await settle();
    products()[2]!.focus();
    data.lines[2].product = "Lid";
    await press(save(), () => {});
    expect(errors()).toBe(0);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0]![0]).toMatchObject({
      lines: [{ product: "Jar" }, { product: "Jar" }, { product: "Lid" }],
    });
  });
});
