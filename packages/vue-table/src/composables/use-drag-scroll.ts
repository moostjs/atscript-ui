import { createDragScroll } from "@atscript/ui-core/table";
import { onBeforeUnmount, type Ref } from "vue";

/** Pointer-drag horizontal scroll (`createDragScroll`) for a container of the calling component. */
export function useDragScroll(el: Ref<HTMLElement | null>): void {
  onBeforeUnmount(createDragScroll(el).start());
}
