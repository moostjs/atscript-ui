import type { TDbActionInfo, TDbActionProcessor } from "@atscript/db-client";

/** UI-side sentinel for the synthesised row-delete processor. */
export const REMOVE_PROCESSOR = "__remove";

/**
 * Action descriptor used everywhere in the table. Widens `processor` to admit
 * the UI-side `__remove` sentinel without leaking into db-client.
 */
export type TTableActionInfo = Omit<TDbActionInfo, "processor" | "disabled"> & {
  processor: TDbActionProcessor | typeof REMOVE_PROCESSOR;
  /**
   * NOT whether the action is disabled: the source text of the server's rule, there for every row
   * of an action that has one. Test {@link disabledReason} for a button of your own.
   */
  disabled?: TDbActionInfo["disabled"];
  /**
   * Set when the action is shown DISABLED for the targeted row(s): the
   * reason the server's `disabled` predicate returned (row
   * `$disabledReasons`), or a client-only action's `enabled(row)` string.
   * Built-in surfaces render it greyed with `aria-disabled` and the reason,
   * and never trigger it; an app's own button or menu item should render
   * the reason too: `aria-disabled={!!action.disabledReason}`. Only on the
   * gated copies a surface renders, never on `state.actions.*`.
   */
  disabledReason?: string;
};

/**
 * A row action the APP owns — it has no server counterpart, so the backend
 * never gates it. Either `href` (rendered as a real anchor, mapped through
 * `state.resolveHref`; a plain click goes there and settles with
 * `kind: 'navigate'`) or `onInvoke` (runs locally, then settles as every
 * action does, with `kind: 'custom'`). With both, `onInvoke` is what a plain
 * click runs.
 *
 * `TRow` is the type of the table's rows: `LocalRowAction<Order>`. It is taken as it is said:
 * which fields a row has depends on what the table asks for.
 */
export interface LocalRowAction<TRow extends Record<string, any> = Record<string, unknown>> {
  /** Unique among the row actions; also the `action.name` of its result. */
  name: string;
  label: string;
  icon?: string;
  intent?: TDbActionInfo["intent"];
  /** Confirmation copy — same `$1` / `$N` substitution as a server action. */
  promptText?: string | [string, string];
  /**
   * Link target for the row: a path of the app without its base path, as a navigate action's
   * `value`, or an address. Rendered as an anchor, mapped through `state.resolveHref`.
   */
  href?: (row: TRow) => string;
  /** Local handler. Awaited; a rejection settles the action as an error result. */
  onInvoke?: (row: TRow, pk?: Record<string, unknown>) => void | Promise<void>;
  /**
   * Per-row gate. `false` hides the action for that row; a non-empty string
   * shows it disabled with that string as the reason.
   * Anything else — `true`, `""` — enables it.
   */
  enabled?: (row: TRow) => boolean | string;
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
export interface RowActionsConfig<TRow extends Record<string, any> = Record<string, unknown>> {
  /** Allowlist of server action names. Omitted = every eligible action. */
  include?: string[];
  /** Denylist of server action names, applied after `include`. */
  exclude?: string[];
  /** Presentation overrides keyed by server action name. */
  overrides?: Record<
    string,
    Partial<Pick<TTableActionInfo, "label" | "icon" | "intent" | "promptText">>
  >;
  /** App-owned actions appended after the server ones. */
  extra?: LocalRowAction<TRow>[];
}

/**
 * Vunor scope names accepted by `state.prompt()`. The confirm button maps
 * `scope` → `scope-{name}` and the `c8-filled` chrome picks contrasting fg
 * automatically. Mirrors action intent semantics — pass `"error"` for
 * destructive ops, `"good"` for affirmations, etc.
 */
export type ConfirmScope = "primary" | "secondary" | "good" | "warn" | "error" | "neutral";
