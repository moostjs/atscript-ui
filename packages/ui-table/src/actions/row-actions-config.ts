import type { LocalRowAction, RowActionsConfig, TTableActionInfo } from "./action-types";
import { applyGate, type ActionBuckets, type ActionGate } from "./intent-scope";

/**
 * A synthesised action for one `RowActionsConfig.extra` entry. It walks the
 * same rendering path as a server action; `$local` carries the app's
 * definition so the href / invoke paths can reach it.
 */
export type LocalActionInfo = TTableActionInfo & { $local: LocalRowAction };

/** The app definition behind a client-only action, or `undefined` for a server action. */
export function localActionOf(action: TTableActionInfo): LocalRowAction | undefined {
  return (action as Partial<LocalActionInfo>).$local;
}

/** Wrap an app-owned action in the descriptor shape the row-actions cell renders. */
export function toLocalActionInfo(local: LocalRowAction): LocalActionInfo {
  return {
    name: local.name,
    label: local.label,
    level: "row",
    processor: "custom",
    value: "",
    icon: local.icon,
    intent: local.intent,
    promptText: local.promptText,
    $local: local,
  };
}

/**
 * A {@link RowActionsConfig} compiled into the two passes a surface runs per
 * row. Built once per config change (not once per row per render), so the
 * `include` / `exclude` sets, the override lookups and the app-owned action
 * descriptors exist once. Surfaces call `resolveRowActions`, not this.
 */
export interface RowActionsPolicy {
  /**
   * Gate + narrow + relabel in ONE pass: the row's server verdict
   * (`rowGate`, from `rowActionGate`) first, then `include` / `exclude`, then
   * `overrides`. That order is the whole safety story: `include` can only
   * narrow what the server allowed for the row, and `overrides`
   * (presentation only) cannot resurrect an action the server gated away.
   * Returns the input reference when nothing changes.
   */
  apply: (buckets: ActionBuckets, rowGate?: ActionGate | null) => ActionBuckets;
  /**
   * The app-owned actions for `row`. `include` lists SERVER action names —
   * being listed in `extra` IS an app action's opt-in — so only `exclude` and
   * the action's own `enabled(row)` apply here: `false` hides it, a non-empty
   * string keeps it disabled with that reason. Pass no row to skip the
   * per-row gate (a surface with no row in hand).
   */
  extra: (row?: Record<string, unknown>) => TTableActionInfo[];
}

const EMPTY: TTableActionInfo[] = Object.freeze([]) as unknown as TTableActionInfo[];

/** The identity policy — used when no `RowActionsConfig` is wired. */
const PASS_THROUGH: RowActionsPolicy = {
  apply: (buckets, rowGate) => applyGate(buckets, rowGate ?? null),
  extra: () => EMPTY,
};

/**
 * Compile a per-screen {@link RowActionsConfig} into a {@link RowActionsPolicy}. `ask` calls an
 * action's `enabled` and says what counts when it throws; by default the caller gets the error.
 */
export function compileRowActionsConfig(
  config: RowActionsConfig | undefined,
  ask: (name: string, enabled: () => boolean | string, otherwise: boolean) => boolean | string = (
    _name,
    enabled,
  ) => enabled(),
): RowActionsPolicy {
  if (!config) return PASS_THROUGH;

  const include = config.include ? new Set(config.include) : null;
  const exclude = config.exclude ? new Set(config.exclude) : null;
  const overrides = config.overrides;
  const allowed = (a: TTableActionInfo) =>
    (!include || include.has(a.name)) && !exclude?.has(a.name);
  const decorate = overrides
    ? (action: TTableActionInfo): TTableActionInfo => {
        const patch = overrides[action.name];
        if (!patch) return action;
        const next = { ...action };
        // Skip `undefined` values so a partial override never erases a
        // label/icon the server declared.
        for (const key of ["label", "icon", "intent", "promptText"] as const) {
          const value = patch[key];
          if (value !== undefined) (next as Record<string, unknown>)[key] = value;
        }
        return next;
      }
    : undefined;

  const locals = (config.extra ?? [])
    .filter((local) => !exclude?.has(local.name))
    .map(toLocalActionInfo);

  return {
    apply: (buckets, rowGate) =>
      applyGate(
        buckets,
        rowGate
          ? (a) => {
              const verdict = rowGate(a);
              return verdict !== false && allowed(a) ? verdict : false;
            }
          : allowed,
        decorate,
      ),
    extra: (row) => {
      if (locals.length === 0) return EMPTY;
      if (row === undefined) return locals;
      return applyGate({ default: undefined, others: locals, rows: EMPTY }, (a) => {
        // Called on its action, which may read `this`.
        const { $local } = a as LocalActionInfo;
        return $local.enabled ? (ask("enabled", () => $local.enabled!(row), false) ?? true) : true;
      }).others;
    },
  };
}
