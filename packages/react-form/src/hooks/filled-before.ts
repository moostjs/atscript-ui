import { useEffect, useState, useSyncExternalStore } from "react";

type Control = HTMLInputElement | HTMLTextAreaElement;

/** Those a hook writes by itself: a password or a one-time code, whose HTML never has the text. */
const taken = new WeakSet<Element>();
export const takenByHook = (element: Element) => taken.add(element);

/**
 * Tells the fields of a form what was filled in on the server's page before the script ran: typed,
 * or by the browser itself. React leaves it on the page and tells nobody, so the form would submit
 * what the server had. Each such control gets the event of its change now, once.
 */
export function useFilledBefore(form: () => HTMLElement | null): void {
  const [hydration] = useState(createHydration);
  // React asks for the third one while it takes over the server's HTML, and only then.
  useSyncExternalStore(neverChanges, nothing, hydration.noteHydration);
  useEffect(() => hydration.finish(form()), [hydration, form]);
}

const neverChanges = () => () => {};
const nothing = () => undefined;

function createHydration() {
  let isHydrated = false;
  return {
    noteHydration: () => {
      isHydrated = true;
    },
    finish(root: HTMLElement | null) {
      if (!isHydrated || !root) return;
      isHydrated = false;
      const changes = [...root.querySelectorAll<HTMLElement>("input, textarea, select")]
        .filter((element) => !taken.has(element))
        .map(changeOf);
      // Not in the effect: React would put the old text back before it renders the new one.
      queueMicrotask(() => {
        for (const tell of changes) tell?.();
      });
    },
  };
}

/** What tells React of the change of a control, or nothing when it is as the server sent it. */
function changeOf(element: HTMLElement): (() => void) | undefined {
  if (element instanceof HTMLSelectElement) {
    const options = [...element.options];
    const chosen = options.find((option) => option.selected);
    const sent = options.findLast((option) => option.hasAttribute("selected")) ?? options[0];
    if (!chosen || chosen === sent) return undefined;
    return () => {
      chosen.selected = true;
      element.dispatchEvent(new Event("change", { bubbles: true }));
    };
  }
  const control = element as Control;
  if (control.type === "checkbox" || control.type === "radio") {
    const { checked, defaultChecked } = control as HTMLInputElement;
    if (checked === defaultChecked || (control.type === "radio" && !checked)) return undefined;
    return () => {
      (control as HTMLInputElement).checked = !checked;
      control.click();
    };
  }
  // As the browser shows what the server sent: without the spaces around an e-mail, for example.
  const sent = control.cloneNode() as Control;
  sent.value = control.defaultValue;
  const { value, selectionStart, selectionEnd } = control;
  if (value === sent.value) return undefined;
  return () => {
    if (control.getAttribute("role") === "combobox") {
      // The text to search for is no data, and a list would open.
      control.value = control.defaultValue;
      return;
    }
    if (control.value !== value) {
      // The change of another control has rendered this one with the old text.
      valueOf(control).set!.call(control, value);
      if (selectionStart !== null) control.setSelectionRange(selectionStart, selectionEnd);
    }
    // React skips an event that brings the text it knows. The copy keeps the input as it is, with
    // its caret and a word being composed.
    Object.getOwnPropertyDescriptor(control, "value")?.set?.call(sent, sent.value);
    control.dispatchEvent(new Event("input", { bubbles: true }));
  };
}

const valueOf = (control: Control) =>
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(control), "value")!;
