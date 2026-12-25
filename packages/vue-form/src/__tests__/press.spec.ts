import { flushPromises } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { RelatedOrder } from "./fixtures/related-rows.as";
import { mountForm } from "./helpers";

/** A press as a browser makes it: the focused field is left before the button is up. */
async function press(button: HTMLElement, whilePressed: () => void) {
  const init = { bubbles: true, cancelable: true, buttons: 1 };
  button.dispatchEvent(new PointerEvent("pointerdown", init));
  button.dispatchEvent(new MouseEvent("mousedown", init));
  (document.activeElement as HTMLElement).blur();
  await nextTick();
  whilePressed();
  button.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
  button.click();
  await flushPromises();
}

describe("a press that takes the focus from a field", () => {
  // WHY: the message of the empty field moved the button before the mouse was up: no click.
  it("shows the message of the field once its click comes; a submit has the data", async () => {
    const { wrapper } = mountForm(RelatedOrder, { attachTo: document.body });
    const errors = () => wrapper.findAll(".as-error-slot[role=alert]").length;
    const products = () => wrapper.findAll<HTMLInputElement>('input[aria-required="true"]');
    const add = () => wrapper.findAll("button").find((b) => /^\W*Add /.test(b.text()))!;
    const save = () => wrapper.get("button[type=submit]");
    await add().trigger("click");
    await save().trigger("click");
    expect(errors()).toBe(1);
    await add().trigger("click");
    await flushPromises();
    expect([products().length, errors()]).toEqual([2, 1]);

    products()[1]!.element.focus();
    await press(add().element as HTMLElement, () => expect(errors()).toBe(1));
    expect([products().length, errors()]).toEqual([3, 2]);

    for (const input of products()) await input.setValue("Jar");
    products()[2]!.element.focus();
    await products()[2]!.setValue("Lid");
    await press(save().element as HTMLElement, () => {});
    expect(errors()).toBe(0);
    expect(wrapper.emitted("submit")).toHaveLength(1);
    expect(wrapper.emitted("submit")![0]![0]).toMatchObject({
      lines: [{ product: "Jar" }, { product: "Jar" }, { product: "Lid" }],
    });
    wrapper.unmount();
  });
});
