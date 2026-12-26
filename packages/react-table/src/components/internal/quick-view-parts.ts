import { useEffect } from "react";
import { useTracked } from "@atscript/react-form/reactivity";
import { createLazyParts } from "@atscript/ui-core/table";
import { useRequiredContext } from "../../hooks/context";
import { coreOf } from "../../hooks/table-handle";

/** What a table with a quick view needs, in a chunk that no other table loads. */
export const quickViewParts = createLazyParts(async () => {
  const [{ CellQuickView }, { AsQuickView }] = await Promise.all([
    import("./cell-quick-view"),
    import("../as-quick-view"),
  ]);
  return { cell: CellQuickView, window: AsQuickView };
});

/** The parts, loaded when they are `needed` first; `undefined` until they are there. */
export function useQuickViewParts(needed: boolean) {
  const core = coreOf(useRequiredContext("useAsCellComponents").table);
  useEffect(() => {
    if (needed) quickViewParts.ask((error) => core.reportError(error, "dialog"));
  }, [needed, core]);
  return useTracked(quickViewParts.parts);
}
