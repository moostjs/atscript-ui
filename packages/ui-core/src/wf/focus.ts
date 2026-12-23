import { nextTick, type Unit } from "../reactivity";
import { createWatcher } from "../units";
import type { UseWfFormReturn } from "./session";

/** Focus the first button (or link) in `el`, unless an element outside it holds focus. */
export function focusFirstButton(el: HTMLElement | null | undefined): void {
  const active = el?.ownerDocument.activeElement;
  // `<body>`, or a dialog's focus trap around `el`, holds nothing.
  if (!el || (active && !active.contains(el))) return;
  el.querySelector<HTMLElement>("button, a[href]")?.focus();
}

/**
 * The button of the error screen (`screen`), which takes the place of a step, gets the focus the
 * step (or the screen before it) dropped. Not at the automatic start: the page keeps its own
 * starting point.
 */
export function createWfErrorFocus(
  wf: UseWfFormReturn,
  screen: () => HTMLElement | null | undefined,
): Unit {
  let shown = false;
  return createWatcher(
    () => !!wf.error.value && !wf.formDef.value,
    async (failed) => {
      if (!failed) return;
      const moves = shown || wf.formKey.value > 0;
      shown = true;
      if (!moves) return;
      await nextTick();
      focusFirstButton(screen());
    },
  );
}
