import type { TTableActionInfo } from "@atscript/ui-table";
import { computed, ref, watch, type ComputedRef, type Ref, type Unit } from "../reactivity";
import type { RowsHost } from "./rows-host";
import type { MainActionRequest, ReactiveTableState } from "./types";

type Row = Record<string, unknown>;

export interface MainActionRegistry {
  hasMainActionListener: Ref<boolean>;
  /**
   * True when `requestMainAction` will do something — either a listener is
   * registered or `actions.default.row` is defined for the fallback path.
   * Read by the Enter-key handler in the nav controller so keyboard
   * activation routes through the same fallback as click.
   */
  hasMainActionAvailable: ComputedRef<boolean>;
  registerMainActionListener: (cb: (req: MainActionRequest) => void) => () => void;
  /** Tells the listeners. */
  tellMainAction: (req: MainActionRequest) => void;
  requestMainAction: (event: KeyboardEvent | MouseEvent) => void;
  /** The same for a row that is not the active one, such as one below its group. */
  runMainAction: (row: Row, absIndex: number, event: KeyboardEvent | MouseEvent) => void;
}

export interface CreateMainActionRegistryOpts {
  getActiveIndex: () => number;
  getActiveRow: () => Row | undefined;
  /** The table's default row action — decides whether a fallback exists at all. */
  getDefaultRowAction?: () => TTableActionInfo | undefined;
  /**
   * Run the fallback for `row`. The orchestrator resolves the row's own
   * default (it may be gated or policy-excluded for that row) — see
   * `use-table-state.ts`.
   */
  invokeFallback?: (row: Row, event: KeyboardEvent | MouseEvent) => void;
  /** The table around one with the rows of a group: its listeners count where there are no own ones. */
  host?: Pick<RowsHost, "hasMainActionListener" | "tellMainAction">;
}

/**
 * Listener registry for the `main-action` event. When listeners are present,
 * `requestMainAction` builds a `MainActionRequest` and dispatches it. When no
 * listener is registered and the table declares a default row action, it
 * hands the active row to `invokeFallback`. The fallback path SHALL NOT
 * construct a `MainActionRequest` payload — there is nothing to receive it.
 */
export function createMainActionRegistry(opts: CreateMainActionRegistryOpts): MainActionRegistry {
  const listeners = new Set<(req: MainActionRequest) => void>();
  const hasMainActionListener = ref(false);
  const isHostAsked = () => opts.host?.hasMainActionListener() ?? false;
  const hasMainActionAvailable = computed(
    () =>
      hasMainActionListener.value || isHostAsked() || opts.getDefaultRowAction?.() !== undefined,
  );
  function tellMainAction(req: MainActionRequest): void {
    for (const cb of listeners) cb(req);
  }

  function registerMainActionListener(cb: (req: MainActionRequest) => void): () => void {
    listeners.add(cb);
    hasMainActionListener.value = listeners.size > 0;
    let disposed = false;
    return () => {
      if (disposed) return;
      disposed = true;
      listeners.delete(cb);
      hasMainActionListener.value = listeners.size > 0;
    };
  }

  function requestMainAction(event: KeyboardEvent | MouseEvent): void {
    const abs = opts.getActiveIndex();
    if (abs < 0) return;
    const row = opts.getActiveRow();
    if (row !== undefined) runMainAction(row, abs, event);
  }

  function runMainAction(row: Row, absIndex: number, event: KeyboardEvent | MouseEvent): void {
    if (listeners.size > 0 || isHostAsked()) {
      const tell = listeners.size > 0 ? tellMainAction : opts.host!.tellMainAction;
      tell({ row, absIndex, event });
      return;
    }

    if (opts.invokeFallback && opts.getDefaultRowAction?.()) {
      opts.invokeFallback(row, event);
    }
  }

  return {
    hasMainActionListener,
    hasMainActionAvailable,
    registerMainActionListener,
    tellMainAction,
    requestMainAction,
    runMainAction,
  };
}

/**
 * Registers `listener` for the main action while started and `enabled()` — not always, because
 * without a listener Enter falls back to the row's default action or to toggling the selection.
 */
export function createMainActionListener(
  state: ReactiveTableState,
  listener: (req: MainActionRequest) => void,
  enabled: () => boolean,
): Unit {
  return {
    start() {
      let unregister: (() => void) | undefined;
      const stop = watch(
        enabled,
        (on) => {
          unregister?.();
          unregister = on ? state.registerMainActionListener(listener) : undefined;
        },
        { immediate: true },
      );
      return () => {
        stop();
        unregister?.();
      };
    },
  };
}
