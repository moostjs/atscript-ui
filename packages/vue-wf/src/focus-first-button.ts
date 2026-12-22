/** Focus the first button (or link) in `el`, unless an element outside it holds focus. */
export function focusFirstButton(el: HTMLElement | undefined): void {
  const active = el?.ownerDocument.activeElement;
  // `<body>`, or a dialog's focus trap around `el`, holds nothing.
  if (!el || (active && !active.contains(el))) return;
  el.querySelector<HTMLElement>("button, a[href]")?.focus();
}
