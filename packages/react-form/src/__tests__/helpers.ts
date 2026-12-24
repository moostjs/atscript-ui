import { createRequire } from "node:module";
import type { ReactNode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { afterEach } from "vitest";

const mounted = new Set<() => void>();
export function unmountAll() {
  for (const unmount of mounted) unmount();
}
afterEach(() => {
  unmountAll();
  document.body.innerHTML = "";
});

/** The scheduler of React DOM itself: its tasks are in there. */
const scheduler = createRequire(createRequire(import.meta.url).resolve("react-dom/client"))(
  "scheduler",
) as {
  unstable_IdlePriority: number;
  unstable_scheduleCallback: (priority: number, run: () => void) => unknown;
};

/** Once React has nothing left to render, however slow the machine is. */
const reactIdle = () =>
  new Promise<void>((resolve) => {
    scheduler.unstable_scheduleCallback(scheduler.unstable_IdlePriority, () => resolve());
  });

/**
 * Lets React, the core and the effects finish. A number of timer turns is not enough: React
 * renders a transition, as of a router, in slices of 5 ms and continues in a later turn.
 */
export const settle = async () => {
  for (let i = 0; i < 3; i++) {
    await new Promise((resolve) => setTimeout(resolve, 0));
    await reactIdle();
  }
};

/**
 * Renders as an app does, without `act` and without `flushSync`: what React does by itself is what
 * is tested, also that it runs the effects of a render in a later task.
 */
export async function render(node: ReactNode) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  root.render(node);
  await settle();
  const unmount = () => {
    if (!mounted.delete(unmount)) return;
    flushSync(() => root.unmount());
  };
  mounted.add(unmount);
  return {
    container,
    unmount,
    rerender: async (next: ReactNode) => {
      root.render(next);
      await settle();
    },
  };
}

type TextElement = HTMLInputElement | HTMLTextAreaElement;

/** Writes past React, as the browser does. */
function write(element: TextElement | HTMLSelectElement, value: string) {
  const property = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), "value")!;
  property.set!.call(element, value);
}

/** One `input` event with the whole text; synchronous, so that a test sees what the event did. */
export function input(element: TextElement, text: string, init: InputEventInit = {}) {
  write(element, text);
  element.dispatchEvent(new InputEvent("input", { bubbles: true, data: text.at(-1), ...init }));
}

export async function type(element: TextElement, text: string) {
  element.focus();
  input(element, text);
  await settle();
}

export async function choose(element: HTMLSelectElement, value: string) {
  write(element, value);
  element.dispatchEvent(new Event("change", { bubbles: true }));
  await settle();
}

export async function click(element: Element | null | undefined) {
  if (!element) throw new Error("There is no such element.");
  (element as HTMLElement).click();
  await settle();
}

export function press(element: Element, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  element.dispatchEvent(event);
  return event;
}

/** What the page says about its inputs, but for what they hold: that is theirs. */
export const markupOf = (root: Element) =>
  root.outerHTML.replaceAll(/ value="[^"]*"/g, "").replaceAll(/>[^<]*<\/textarea>/g, ">");

/** The shell of the field with this label. */
export function field(root: ParentNode, label: string): HTMLElement {
  const found = [...root.querySelectorAll(".as-field-label")].find(
    (element) => element.textContent?.trim() === label,
  );
  const shell = found?.closest<HTMLElement>(".as-default-field");
  if (!shell) throw new Error(`There is no field "${label}".`);
  return shell;
}

export function control(root: ParentNode, label: string): HTMLInputElement;
export function control(root: ParentNode, label: string, tag: "select"): HTMLSelectElement;
export function control(root: ParentNode, label: string, tag = "input, textarea"): Element {
  return field(root, label).querySelector(tag)!;
}

/** The section with this title. */
export function section(root: ParentNode, title: string): HTMLDetailsElement {
  const found = [...root.querySelectorAll("h3, h4")].find(
    (element) => element.textContent?.replace(/\s+/g, " ").trim() === title,
  );
  const details = found?.closest("details");
  if (!details) throw new Error(`There is no section "${title}".`);
  return details;
}

export function button(root: ParentNode, text: string): HTMLButtonElement {
  const found = [...root.querySelectorAll("button")].find(
    (element) =>
      element.textContent?.trim() === text || element.getAttribute("aria-label") === text,
  );
  if (!found) throw new Error(`There is no button "${text}".`);
  return found;
}
