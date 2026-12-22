import type { SelectionMode } from "@atscript/ui-table";
import type { NavKeyOptions, ReactiveTableState, TableNavBridge } from "./types";

// Bridge-specific consumption rules. Space, Home, End (unmodified), and
// printable keys MUST never be consumed so the user can keep typing in the
// input. Modifier-arrow combinations ARE consumed (delegated to handleNavKey).
function isPassthroughKey(event: KeyboardEvent): boolean {
  const key = event.key;
  const meta = event.metaKey;
  const ctrl = event.ctrlKey;
  const alt = event.altKey;
  if (key === " ") return true;
  if (key.length === 1 && !meta && !ctrl && !alt) return true;
  if ((key === "Home" || key === "End") && !meta && !ctrl && !alt) return true;
  return false;
}

export interface UseTableNavBridgeOptions extends Omit<NavKeyOptions, "mode"> {
  /**
   * Selection mode source. Pass a function (`() => selectMode.value`) so
   * the bridge re-reads on every dispatch — Enter semantics depend on mode,
   * but selection mode lives on the renderer's `:select` prop, not state.
   * Default `"none"` (Enter only fires main-action).
   */
  mode?: SelectionMode | (() => SelectionMode);
}

/**
 * A keyboard bridge for an external `<input>` that drives the table's navigation without losing
 * focus. `opts.enterAction` and `opts.mode` are its defaults; per-call options win.
 */
export function createNavBridge(
  state: ReactiveTableState,
  opts?: UseTableNavBridgeOptions,
): TableNavBridge {
  const defaultEnterAction = opts?.enterAction;
  const modeOpt = opts?.mode;
  const readMode = (): SelectionMode => {
    if (typeof modeOpt === "function") return modeOpt();
    return modeOpt ?? "none";
  };

  function onKeydown(event: KeyboardEvent, callOpts?: NavKeyOptions): void {
    if (isPassthroughKey(event)) return;
    state.handleNavKey(event, {
      enterAction: callOpts?.enterAction ?? defaultEnterAction,
      mode: callOpts?.mode ?? readMode(),
    });
  }

  return {
    onKeydown,
    activeIndex: state.activeIndex,
    setActive: state.setActive,
    clearActive: state.clearActive,
  };
}
