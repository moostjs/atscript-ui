import { createNavBridge, type UseTableNavBridgeOptions } from "@atscript/ui-core/table";
import type { ReactiveTableState, TableNavBridge } from "../types";
import { useTableContextOptional } from "./use-table-state";

/**
 * Construct a keyboard-bridge for an external `<input>` to drive table nav
 * without losing focus. Without args, injects the nearest `<as-table-root>`
 * context's state. With an explicit `state`, binds to that state. With
 * `opts.enterAction`, the returned bridge's `onKeydown` defaults to that
 * enter-action (per-call options still win).
 *
 * Each call returns a fresh bridge object — callers that need stable
 * identity should bind once at setup and reuse the binding.
 */
export function useTableNavBridge(
  state?: ReactiveTableState,
  opts?: UseTableNavBridgeOptions,
): TableNavBridge {
  let target: ReactiveTableState | undefined = state;
  if (!target) {
    const ctx = useTableContextOptional();
    if (!ctx) {
      throw new Error("[atscript-ui] useTableNavBridge() called outside of <as-table-root>.");
    }
    target = ctx.state;
  }
  return createNavBridge(target, opts);
}
