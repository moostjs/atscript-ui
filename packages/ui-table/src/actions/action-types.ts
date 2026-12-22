import type { TDbActionInfo, TDbActionProcessor } from "@atscript/db-client";

/** UI-side sentinel for the synthesised row-delete processor. */
export const REMOVE_PROCESSOR = "__remove";

/**
 * Action descriptor used everywhere in vue-table. Widens `processor` to admit
 * the UI-side `__remove` sentinel without leaking into db-client.
 */
export type TVueTableActionInfo = Omit<TDbActionInfo, "processor"> & {
  processor: TDbActionProcessor | typeof REMOVE_PROCESSOR;
  /**
   * Set when the action is shown DISABLED for the targeted row(s): the
   * reason the server's `disabled` predicate returned (row
   * `$disabledReasons`), or a client-only action's `enabled(row)` string.
   * Built-in surfaces render it greyed with `aria-disabled` and the reason,
   * and never trigger it; a custom `button` / `menu-item` slot should render
   * the reason too. Not to be confused with `TDbActionInfo.disabled` — the
   * server predicate's source. Only on the gated copies a surface renders,
   * never on `state.actions.*`.
   */
  disabledReason?: string;
};

/**
 * A row action the APP owns — it has no server counterpart, so the backend
 * never gates it. Either `href` (rendered as a real anchor, mapped through
 * `state.resolveHref`) or `onInvoke` (runs locally, then settles as an
 * `@action` emit with `kind: 'custom'`).
 */
export interface LocalRowAction {
  /** Unique among the row actions; also the `@action` emit's `action.name`. */
  name: string;
  label: string;
  icon?: string;
  intent?: TDbActionInfo["intent"];
  /** Confirmation copy — same `$1` / `$N` substitution as a server action. */
  promptText?: string | [string, string];
  /** Link target for the row. Rendered as an anchor, mapped through `state.resolveHref`. */
  href?: (row: Record<string, unknown>) => string;
  /** Local handler. Awaited; a rejection settles the action as an error result. */
  onInvoke?: (row: Record<string, unknown>, pk?: Record<string, unknown>) => void | Promise<void>;
  /**
   * Per-row gate. `false` hides the action for that row; a non-empty string
   * shows it disabled with that string as the reason.
   * Anything else — `true`, `""` — enables it.
   */
  enabled?: (row: Record<string, unknown>) => boolean | string;
}

/**
 * Per-screen presentation policy for the row-actions cell. Narrows and
 * relabels what the server declared, and appends app-owned actions.
 *
 * Backend eligibility stays authoritative: `include` / `exclude` can only
 * narrow the set a row's `$actions` already allows, and `overrides` only
 * change how an action looks — neither can surface an action the server
 * gated away.
 */
export interface RowActionsConfig {
  /** Allowlist of server action names. Omitted = every eligible action. */
  include?: string[];
  /** Denylist of server action names, applied after `include`. */
  exclude?: string[];
  /** Presentation overrides keyed by server action name. */
  overrides?: Record<
    string,
    Partial<Pick<TVueTableActionInfo, "label" | "icon" | "intent" | "promptText">>
  >;
  /** App-owned actions appended after the server ones. */
  extra?: LocalRowAction[];
}

/**
 * Vunor scope names accepted by `state.prompt()`. The confirm button maps
 * `scope` → `scope-{name}` and the `c8-filled` chrome picks contrasting fg
 * automatically. Mirrors action intent semantics — pass `"error"` for
 * destructive ops, `"good"` for affirmations, etc.
 */
export type ConfirmScope = "primary" | "secondary" | "good" | "warn" | "error" | "neutral";
