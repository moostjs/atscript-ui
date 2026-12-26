/** The button "Try again", else the point of a chart that the Tab key reaches. */
const NEXT = "[role=alert] button, [role=option][tabindex='0']";

/**
 * The element with the focus has been taken out of `root`: the focus goes to what came in its
 * place, else to `root` itself, and does not fall to the page. Not when the user has moved on.
 */
export function giveFocusBack(root: HTMLElement): void {
  if ((document.activeElement ?? document.body) !== document.body) return;
  const next = root.querySelector<HTMLElement>(NEXT);
  if (!next && !root.hasAttribute("tabindex")) {
    // For this once: a click on it is not to take the focus.
    root.tabIndex = -1;
    root.addEventListener("blur", () => root.removeAttribute("tabindex"), { once: true });
  }
  (next ?? root).focus({ preventScroll: true });
}
