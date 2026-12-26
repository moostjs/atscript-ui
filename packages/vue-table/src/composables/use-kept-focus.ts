import { onBeforeUpdate, onUpdated, type Ref } from "vue";

/**
 * When an update of the calling component takes out the element with the focus, as it does with the
 * button "Try again", the focus goes to what came in its place: such a button, the Tab stop of a
 * list, or `root` itself. Without this it would fall to the page.
 */
export function useKeptFocus(root: Readonly<Ref<HTMLElement | null>>): void {
  let had = false;
  onBeforeUpdate(() => {
    had = !!root.value?.contains(document.activeElement);
  });
  onUpdated(() => {
    const el = root.value;
    if (!had || !el || (document.activeElement ?? document.body) !== document.body) return;
    const next = el.querySelector<HTMLElement>("[role=alert] button, [role=option][tabindex='0']");
    if (!next) {
      // For this once: a click on it is not to take the focus.
      el.tabIndex = -1;
      el.addEventListener("blur", () => el.removeAttribute("tabindex"), { once: true });
    }
    (next ?? el).focus({ preventScroll: true });
  });
}
