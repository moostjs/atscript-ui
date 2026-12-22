import { createColumnDrag, type UseColumnHeaderDragResizeOptions } from "@atscript/ui-core/table";
import { onBeforeUnmount } from "vue";

export function useColumnHeaderDragResize(opts: UseColumnHeaderDragResizeOptions) {
  const drag = createColumnDrag(opts);
  onBeforeUnmount(drag.dispose);

  function thClasses(path: string): Record<string, boolean> {
    const reorder = opts.reorderable();
    const resize = opts.resizable();
    if (!reorder && !resize) return {};
    return {
      "as-th-reorderable": reorder,
      "as-th-dragging": reorder && drag.dragSourcePath.value === path,
      "as-th-drop-indicator-before":
        reorder &&
        drag.dropTarget.value?.path === path &&
        drag.dropTarget.value?.position === "before",
      "as-th-drop-indicator-after":
        reorder &&
        drag.dropTarget.value?.path === path &&
        drag.dropTarget.value?.position === "after",
      "as-th-resizing": resize && drag.resizingPath.value === path,
    };
  }

  return { ...drag, thClasses };
}
