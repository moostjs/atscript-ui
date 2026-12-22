import type { Locator } from "@playwright/test";

/**
 * Sets the value of an input at once and tells the page, as the browser does it: past the
 * `value` property React puts on the element, by which it would take the text for its own.
 */
export async function writeValue(input: Locator, value: string): Promise<void> {
  await input.evaluate((element, text) => {
    const property = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!;
    property.set!.call(element, text);
    element.dispatchEvent(new Event("input", { bubbles: true }));
  }, value);
}
