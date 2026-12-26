import { giveFocusBack } from "@atscript/ui-core/table";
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
    if (had && root.value) giveFocusBack(root.value);
  });
}
