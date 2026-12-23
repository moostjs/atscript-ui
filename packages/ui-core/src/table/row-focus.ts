/** What a control of a row can open: the row is still where the focus came from. */
const LAYERS = "[role=dialog], [role=alertdialog], [role=menu]";

/**
 * Keeps the focus in the table: when the row whose control has it is taken out (the last one was
 * deleted), also while a dialog opened from there is open, the rows (`<tbody>`) get it. Returns
 * what stops it.
 */
export function keepRowFocus(container: HTMLElement): () => void {
  if (typeof MutationObserver === "undefined") return () => {};
  const { body } = document;
  let held: Element | undefined;

  const observer = new MutationObserver(() => {
    if (!held || held.isConnected) return;
    const { activeElement } = document;
    // Still in the dialog: its own end is the next change.
    if (activeElement && activeElement !== body) return;
    release();
    container.querySelector<HTMLElement>("tbody[tabindex]")?.focus({ preventScroll: true });
  });
  function release() {
    held = undefined;
    observer.disconnect();
  }

  const onFocusIn = ({ target }: FocusEvent) => {
    const el = target as Element;
    if (container.contains(el) && el.closest("tr")?.closest("tbody[tabindex]")) {
      if (!held) {
        observer.observe(container, { childList: true, subtree: true });
        observer.observe(body, { childList: true });
      }
      held = el;
    } else if (!el.closest(LAYERS)) release();
  };
  // A press beside every control. An element taken out may say so too, before it is gone.
  const onFocusOut = ({ target, relatedTarget }: FocusEvent) => {
    if (relatedTarget || target !== held) return;
    queueMicrotask(() => {
      if (target === held && held?.isConnected && document.activeElement === body) release();
    });
  };
  document.addEventListener("focusin", onFocusIn, true);
  document.addEventListener("focusout", onFocusOut, true);
  return () => {
    document.removeEventListener("focusin", onFocusIn, true);
    document.removeEventListener("focusout", onFocusOut, true);
    release();
  };
}
