import { createLazyParts } from "@atscript/ui-core/table";

/** What a table with a quick view needs, in a chunk that no other table loads. */
export const quickViewParts = createLazyParts(async () => {
  const [cell, window] = await Promise.all([
    import("../components/internal/as-cell-quick-view.vue"),
    import("../components/as-quick-view.vue"),
  ]);
  return { cell: cell.default, window: window.default };
});
