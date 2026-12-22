import type { TDbActionInfo } from "@atscript/db-client";
import { getCellValue } from "@atscript/ui-table";
import { setByPath, getUiTexts, stableValueKey, type TableDef, type UiT } from "@atscript/ui";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import {
  REMOVE_PROCESSOR,
  type ActionQueryTarget,
  type ActionResult,
  type ActionSelectionTarget,
  type ActionTriggerOpts,
  type ConfirmScope,
  type InvokeOpts,
  type ReactiveTableState,
  type TableActionsState,
  type TVueTableActionInfo,
} from "../../types";

type ActionLevel = TVueTableActionInfo["level"];

/**
 * Read a row's server-evaluated `$actions: string[]` — the names of NOT-disabled
 * row/rows-level actions for that row. Returns `null` when the row carries no
 * `$actions` (legacy server, `?$actions` opt-out, or table-level surfaces) so
 * callers can skip the filter pass and keep the source-array reference stable.
 */
function actionNamesOf(row: unknown): string[] | null {
  const raw = (row as { $actions?: unknown } | null | undefined)?.$actions;
  return Array.isArray(raw) ? (raw as string[]) : null;
}

/**
 * A row's raw `$disabledReasons` object — action name → the reason its
 * `disabled` predicate returned for that row — or
 * `null` when it is missing or not a plain object. Read lazily (no copy): the
 * gates look names up with {@link ownReason}.
 */
function reasonsObjectOf(row: unknown): Record<string, unknown> | null {
  const raw = (row as { $disabledReasons?: unknown } | null | undefined)?.$disabledReasons;
  return raw !== null && typeof raw === "object" && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : null;
}

/**
 * `raw[name]` when it is an OWN non-empty string, else `undefined` — so an
 * action named after an `Object.prototype` member (`constructor`,
 * `toString`) never reads an inherited function as its verdict, and a
 * malformed value can never surface an action (it only decides between
 * disabled and hidden).
 */
function ownReason(raw: Record<string, unknown>, name: string): string | undefined {
  if (!Object.hasOwn(raw, name)) return undefined;
  const reason = raw[name];
  return typeof reason === "string" && reason !== "" ? reason : undefined;
}

/**
 * Per-action verdict of a gate: `true` keeps the action as is, `false` drops
 * it (hidden), a non-empty string keeps it DISABLED with that string as the
 * reason (`""` counts as `true`).
 */
export type ActionVerdict = boolean | string;
export type ActionGate = (a: TVueTableActionInfo) => ActionVerdict;

/**
 * Apply one verdict to `a`: `false` → `undefined` (dropped), a non-empty
 * string → a COPY carrying `disabledReason` (shared source descriptors are
 * never mutated), anything else → `a` itself.
 */
export function withVerdict(
  a: TVueTableActionInfo,
  verdict: ActionVerdict,
): TVueTableActionInfo | undefined {
  if (verdict === false) return undefined;
  return typeof verdict === "string" && verdict !== "" ? { ...a, disabledReason: verdict } : a;
}

/**
 * Gate factory: an action is available when its name is in `allowed`; one
 * that is not but has a reason (`reasonOf`) is shown disabled with it; any
 * other is hidden (disabled without a reason). The synthesised remove action
 * (`REMOVE_PROCESSOR`) is the sole exemption — it is built client-side and its
 * name never appears in the server's `$actions`, so its visibility is
 * governed by `canRemove` (the server still authorises the actual delete at
 * call time). Shared by the single-row and bulk gates.
 */
function gateFor(allowed: Set<string>, reasonOf: (name: string) => string | undefined): ActionGate {
  return (a) =>
    a.processor === REMOVE_PROCESSOR || allowed.has(a.name) || (reasonOf(a.name) ?? false);
}

const NO_REASON = (): undefined => undefined;

/**
 * Build a per-row availability gate from `row.$actions` + `row.$disabledReasons`.
 * Every server-declared row/rows action — regardless of processor (`backend`,
 * `navigate`, `custom`, …) — is gated by its per-row verdict: the server
 * augmenter evaluates each action's `disabled` predicate for the row and emits
 * the surviving names, plus the reason of each action disabled WITH one.
 * In `$actions` → enabled; in `$disabledReasons` → disabled with the reason;
 * in neither → hidden. Returns `null` when the row carries no `$actions`
 * (see {@link actionNamesOf}).
 */
export function rowActionGate(row: unknown): ActionGate | null {
  const names = actionNamesOf(row);
  if (!names) return null;
  const raw = reasonsObjectOf(row);
  return gateFor(new Set(names), raw ? (name) => ownReason(raw, name) : NO_REASON);
}

/**
 * `true` when `action` is a gated copy kept DISABLED (`disabledReason`) —
 * rendered, never triggered. The one predicate every surface checks.
 */
export function isActionDisabled(action: TVueTableActionInfo): boolean {
  return !!action.disabledReason;
}

/** Actions by role on one surface: its default, the others, and the rows-level ones. */
export interface ActionBuckets {
  default: TVueTableActionInfo | undefined;
  others: TVueTableActionInfo[];
  rows: TVueTableActionInfo[];
}

/**
 * Walk a `{default, others, rows}` triple once: apply `gate`'s verdict to
 * each action ({@link withVerdict}), then run each survivor through `map`.
 * Both are optional. Source references stay stable downstream (no spurious
 * recomputes in consumers that compare array identity): an array whose every
 * action comes back unchanged is returned as is, and so is the whole
 * `buckets` object when nothing changed. Shared by the single-row, bulk
 * (`applyRowsGate`) and per-screen-policy paths.
 */
export function applyGate(
  buckets: ActionBuckets,
  gate: ActionGate | null,
  map?: (a: TVueTableActionInfo) => TVueTableActionInfo,
): ActionBuckets {
  if (!gate && !map) return buckets;
  const admit = (a: TVueTableActionInfo): TVueTableActionInfo | undefined => {
    const kept = gate ? withVerdict(a, gate(a)) : a;
    return kept && map ? map(kept) : kept;
  };
  const walk = (list: TVueTableActionInfo[]): TVueTableActionInfo[] => {
    let out: TVueTableActionInfo[] | null = null;
    for (let i = 0; i < list.length; i++) {
      const a = list[i]!;
      const kept = admit(a);
      if (out === null) {
        if (kept === a) continue;
        out = list.slice(0, i);
      }
      if (kept) out.push(kept);
    }
    return out ?? list;
  };
  const def = buckets.default && admit(buckets.default);
  const others = walk(buckets.others);
  const rows = walk(buckets.rows);
  return def === buckets.default && others === buckets.others && rows === buckets.rows
    ? buckets
    : { default: def, others, rows };
}

/** Distinct reasons listed on a bulk surface before the rest collapse into "+N more". */
const MAX_BULK_REASONS = 3;

function joinReasons(reasons: ReadonlySet<string>): string {
  const list = [...reasons];
  if (list.length <= MAX_BULK_REASONS) return list.join("; ");
  const rest = list.length - MAX_BULK_REASONS;
  return `${list.slice(0, MAX_BULK_REASONS).join("; ")}; ${getUiTexts().t("UI_MORE", { count: rest })}`;
}

/**
 * Build a BULK availability gate from the UNION of every selected row's
 * server `$actions`: an action is enabled when AT LEAST ONE selected row allows
 * it, even if absent from the rest. The server re-checks every row at invoke
 * time (`onDisabledRows`: `'skip'` runs on the qualifying rows, `'reject'` —
 * the default — answers 409 with the per-row reasons, surfaced as the
 * action's error result), so offering an action part of the selection can use
 * is strictly better UX than hiding it. An action NO selected row allows is
 * shown disabled when at least one row gave a reason (the distinct reasons
 * joined, capped at {@link MAX_BULK_REASONS}), hidden otherwise. The
 * synthesised remove action (`REMOVE_PROCESSOR`) is the sole exemption: it is
 * built client-side and never appears in any server `$actions`. Returns `null`
 * when NO row carries a `$actions` array (legacy server / `?$actions` opt-out)
 * so callers skip the filter pass and keep array identity stable; rows with an
 * empty `$actions: []` still count as "the server spoke" and therefore disable
 * normal actions. Pass only rows that are loaded — see `state.selectedRowObjects`.
 */
export function rowsActionGate(rows: readonly unknown[]): ActionGate | null {
  let union: Set<string> | null = null;
  let reasons: Map<string, Set<string>> | null = null;
  for (const row of rows) {
    const names = actionNamesOf(row);
    if (!names) continue;
    union ??= new Set<string>();
    for (const name of names) union.add(name);
    const raw = reasonsObjectOf(row);
    if (!raw) continue;
    for (const name of Object.keys(raw)) {
      const reason = raw[name];
      if (typeof reason !== "string" || reason === "") continue;
      reasons ??= new Map();
      let set = reasons.get(name);
      if (!set) reasons.set(name, (set = new Set()));
      set.add(reason);
    }
  }
  if (!union) return null;
  if (!reasons) return gateFor(union, NO_REASON);
  // Joined lazily, once per asked name — most names are enabled and never ask.
  const byName = reasons;
  const joined = new Map<string, string>();
  return gateFor(union, (name) => {
    let text = joined.get(name);
    if (text === undefined) {
      const set = byName.get(name);
      if (!set) return undefined;
      joined.set(name, (text = joinReasons(set)));
    }
    return text;
  });
}

/**
 * Disabled reason of a non-query-target action in a query selection, in
 * English: `queryTargetGate` returns it as the UI text
 * `UI_ACTION_QUERY_UNSUPPORTED`, in the UI locale.
 */
export const QUERY_TARGET_UNSUPPORTED_REASON = AS_UI_MESSAGES.UI_ACTION_QUERY_UNSUPPORTED;

/**
 * The gate a query selection ("every row matching the query") puts on the
 * `'rows'` actions: enabled iff the action takes a query target
 * (`queryTarget`) of at least `count` rows; otherwise kept DISABLED with the
 * reason ({@link QUERY_TARGET_UNSUPPORTED_REASON}, or "At most {max} rows").
 * The loaded rows' `$actions` are deliberately not consulted — a sample of
 * the matching rows cannot speak for the rest; the server gates every row
 * when the action runs.
 */
export function queryTargetGate(count: number, t: UiT = getUiTexts().t): ActionGate {
  return (a) => {
    if (!a.queryTarget) return t("UI_ACTION_QUERY_UNSUPPORTED");
    const max = a.queryTarget.maxRows;
    return count > max ? t("UI_ACTION_AT_MOST", { rows: rowsLabel(max, t) }) : true;
  };
}

/**
 * Apply the BULK union gate to a `{default, others, rows}` triple — what a
 * toolbar offers for the selected rows (pass the LOADED ones,
 * `state.selectedRowObjects`). See {@link rowsActionGate} for the union
 * semantics; identity-stable (returns the input `buckets` reference) when no
 * selected row carries `$actions`.
 */
export function applyRowsGate(buckets: ActionBuckets, rows: readonly unknown[]): ActionBuckets {
  return applyGate(buckets, rowsActionGate(rows));
}

/**
 * Map `TDbActionInfo['intent']` (positive/negative/warning/primary/secondary)
 * onto a vunor scope name accepted by `state.prompt()`. Used by row-actions
 * and table-actions cells when surfacing an action's confirmation dialog —
 * `negative → error`, `positive → good`, `warning → warn`, the rest pass
 * through verbatim. Undefined intent → undefined scope (button stays default
 * primary via the dialog's `c8-filled` chrome).
 */
export function intentToScope(intent: TDbActionInfo["intent"]): ConfirmScope | undefined {
  switch (intent) {
    case "positive":
      return "good";
    case "negative":
      return "error";
    case "warning":
      return "warn";
    case "primary":
      return "primary";
    case "secondary":
      return "secondary";
    default:
      return undefined;
  }
}

/** The value at a dot `path` of `row` (a flat dotted key wins). */
function valueAt(row: Record<string, unknown>, path: string): unknown {
  return Object.hasOwn(row, path) ? row[path] : getCellValue(row, path);
}

/** Write `value` at a dot `path` of `out`, creating the nested objects. */
function setAt(out: Record<string, unknown>, path: string, value: unknown): void {
  setByPath({ value: out }, path, value);
}

/**
 * The fields an action identifier is built from — `tableDef.identifierFields`
 * (`preferredId` plus every delegated action's `idMap` path), falling back to
 * `preferredId` for a hand-built `TableDef` without it.
 */
export function identifierFieldsOf(def: TableDef | null | undefined): readonly string[] {
  return def?.identifierFields ?? def?.preferredId ?? [];
}

/**
 * Build the identifier object to forward to `client.action` / `client.remove`.
 *
 * Per `@atscript/db-client` invariant #11, identifier bodies are object-only
 * — never bare scalars, even for single-field PK tables. This helper accepts:
 * - a row-shaped object (default `rowValueFn`) → picks the `fields` (a dot
 *   path keeps the row's nesting: `ref.key` → `{ ref: { key } }`);
 * - a scalar value when `fields` has exactly one entry (consumers that
 *   override `rowValueFn` to return the PK scalar) → wraps it.
 *
 * `fields` is usually `identifierFields` (see {@link identifierFieldsOf}), so
 * the identifier carries what a delegated action maps from; each action then
 * takes the part it needs ({@link actionIdentifiers}).
 *
 * Returns `undefined` when `fields` is empty, the source is
 * `null`/`undefined`, or a scalar can't be paired with a single field.
 */
export function extractIdentifier(
  source: unknown,
  fields: readonly string[],
): Record<string, unknown> | undefined {
  if (source === undefined || source === null) return undefined;
  if (fields.length === 0) return undefined;

  if (typeof source === "object" && !Array.isArray(source)) {
    const row = source as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const k of fields) setAt(out, k, valueAt(row, k));
    return out;
  }

  if (fields.length === 1) {
    return { [fields[0]!]: source };
  }

  return undefined;
}

/**
 * Map a list of sources (full row objects or scalar `rowValueFn` values)
 * through `extractIdentifier`. Scalar sources resolve to their loaded row via
 * `state.rowOf` so consumers that override `rowValueFn` to return a scalar
 * can still reconstruct multi-field identifiers; a scalar whose row is not
 * loaded falls back to itself (a single field wraps it — or, when `fields`
 * has several, the table's single-field `preferredId` does).
 */
export function collectIdentifiers(
  state: ReactiveTableState,
  sources: readonly unknown[],
  fields: readonly string[],
): Record<string, unknown>[] {
  if (fields.length === 0 || sources.length === 0) return [];
  const out: Record<string, unknown>[] = [];
  for (const s of sources) {
    if (s === undefined || s === null) continue;
    const row = state.rowOf(s);
    const id =
      extractIdentifier(row ?? s, fields) ??
      (row ? undefined : extractIdentifier(s, preferredIdOf(state)));
    if (id) out.push(id);
  }
  return out;
}

/** The fields `action` is addressed by: its `idMap` paths, else `preferredId`. */
function actionFields(
  action: Pick<TVueTableActionInfo, "idMap">,
  preferredId: readonly string[],
): readonly string[] {
  return action.idMap ? Object.values(action.idMap) : preferredId;
}

/**
 * The identifiers `action` is sent, from the table's identifiers (built
 * from `identifierFields`): a delegated action (`idMap`) keeps exactly its
 * map's paths — the client maps them to the owner's identification — any
 * other action exactly the `preferredId` fields, the identification the
 * server validates. No fields → no identifiers. Identifiers already in that
 * shape come back as the same array.
 */
export function actionIdentifiers(
  action: Pick<TVueTableActionInfo, "idMap">,
  ids: Record<string, unknown>[],
  preferredId: readonly string[],
): Record<string, unknown>[] {
  const fields = actionFields(action, preferredId);
  if (fields.length === 0) return [];
  const flat = !fields.some((f) => f.includes("."));
  const exact = (id: Record<string, unknown>) => {
    const keys = Object.keys(id);
    return keys.length === fields.length && fields.every((f) => f in id);
  };
  if (flat && ids.every(exact)) return ids;
  return project(ids, fields, setAt);
}

/** `ids` cut down to `fields`, each written with `write`. */
function project(
  ids: Record<string, unknown>[],
  fields: readonly string[],
  write: (out: Record<string, unknown>, field: string, value: unknown) => void,
): Record<string, unknown>[] {
  return ids.map((id) => {
    const out: Record<string, unknown> = {};
    for (const f of fields) write(out, f, valueAt(id, f));
    return out;
  });
}

/**
 * A query target's `exclude` for `action`: like {@link actionIdentifiers},
 * but keyed by the flat (dotted) field names — the shape the server matches
 * exclusions by.
 */
function excludeIdentifiers(
  action: Pick<TVueTableActionInfo, "idMap">,
  ids: Record<string, unknown>[],
  preferredId: readonly string[],
): Record<string, unknown>[] {
  const fields = actionFields(action, preferredId);
  if (fields.length === 0) return [];
  return project(ids, fields, (out, f, v) => {
    out[f] = v;
  });
}

/**
 * Accessible name of an action trigger. A disabled action appends its reason
 * (`"Ship, Order already shipped"` — the same `label, reason` shape as the
 * selection checkbox of a non-selectable row), so screen readers announce WHY
 * next to the disabled state.
 */
export function ariaLabelFor(action: TVueTableActionInfo): string {
  const label = action.label || action.name;
  return action.disabledReason ? `${label}, ${action.disabledReason}` : label;
}

/** `aria-disabled` value for a rendered action — `"true"` on a disabled copy, else unset. */
export function ariaDisabled(action: TVueTableActionInfo): "true" | undefined {
  return isActionDisabled(action) ? "true" : undefined;
}

/**
 * Whether a trigger renders as a real anchor: it has a resolved `href` and no
 * `promptText` (a confirm dialog must guard the navigation, so a prompted
 * action stays a button — mod/middle-click on it still confirms → new tab).
 * A disabled action never has an href (see `state.actions.href`), so it is
 * never a link.
 */
export function isLinkTrigger(action: TVueTableActionInfo, href: string | undefined): boolean {
  return href !== undefined && !action.promptText;
}

/**
 * Element + attributes of a primary action trigger (the single row-actions
 * button, the toolbar default) — the one home for anchor-vs-button and the
 * disabled rendering: a disabled action is an `aria-disabled` button (kept
 * focusable so the reason in its accessible name / tooltip stays reachable).
 */
export function triggerBindings(action: TVueTableActionInfo, href: string | undefined) {
  const asLink = isLinkTrigger(action, href);
  const label = ariaLabelFor(action);
  return {
    tag: asLink ? "a" : "button",
    attrs: {
      href: asLink ? href : undefined,
      type: asLink ? undefined : "button",
      "aria-disabled": ariaDisabled(action),
      "aria-label": label,
      title: label,
    },
  } as const;
}

/**
 * Compose the runtime intent class — `as-{prefix}-intent-{intent}` — applied
 * by both `<AsRowActions>` and `<AsTableActions>` on buttons + menu items.
 * Returns `undefined` when the action declares no intent so callers can
 * spread the result into a class array without conditional plumbing.
 */
export function intentClass(prefix: string, action: TVueTableActionInfo): string | undefined {
  return action.intent ? `${prefix}-intent-${action.intent}` : undefined;
}

/**
 * `true` for an unmodified main-button click — the only click an anchor-mode
 * navigate action intercepts (preventDefault + SPA invoke path). Modified /
 * middle / right clicks fall through to native anchor behaviour. Mirrors
 * vue-router's `guardEvent`, including the bail on an already-handled event.
 */
export function isPlainLeftClick(e: MouseEvent): boolean {
  return (
    !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey
  );
}

/** `true` for the "open in new tab" chord on a button: cmd/ctrl + main-button click. */
export function isModClick(e: MouseEvent): boolean {
  return e.button === 0 && (e.ctrlKey || e.metaKey);
}

/**
 * Gesture handler set for an action trigger (the single CTA anchor/button
 * and the `…` menu) shared by `<AsRowActions>` and `<AsTableActions>`.
 * Parameterized only by what the surface triggers on (`opts`), so the
 * click-dispatch policy — plain left → `state.actions.trigger`, cmd/ctrl or
 * middle on a prompted navigate button → the same with `newTab` — has a
 * single home. A disabled action needs no guard here: it has no href
 * (`state.actions.href`), and `trigger` refuses it.
 */
export function createNavigateGestures(
  state: ReactiveTableState,
  opts: () => Pick<ActionTriggerOpts, "row" | "ids" | "target">,
) {
  function trigger(action: TVueTableActionInfo, event?: KeyboardEvent | MouseEvent) {
    return state.actions.trigger(action, { ...opts(), event });
  }
  /** Confirm → open the action's link in a new tab. */
  function openNewTab(action: TVueTableActionInfo): void {
    void state.actions.trigger(action, { ...opts(), newTab: true });
  }
  return {
    trigger,
    openNewTab,
    /** The action's link for the surface's row(s) — `state.actions.href`. */
    hrefFor: (action: TVueTableActionInfo) => state.actions.href(action, opts()),
    /**
     * Unified primary-trigger click. Anchor mode intercepts ONLY plain left
     * clicks (preventDefault + `trigger`) and yields modified clicks to
     * native anchor behaviour; button mode sends cmd/ctrl-click on a
     * promptText navigate action (`href` present while not an anchor)
     * through confirm → new tab, everything else through `trigger`.
     */
    onTriggerClick(action: TVueTableActionInfo, href: string | undefined, event: MouseEvent): void {
      if (isLinkTrigger(action, href)) {
        if (!isPlainLeftClick(event)) return;
        event.preventDefault();
      } else if (href !== undefined && isModClick(event)) {
        openNewTab(action);
        return;
      }
      void trigger(action, event);
    },
    /**
     * Middle click on a promptText navigate button → confirm → new tab.
     * Anchors skip this — the browser's native middle-click handles them.
     */
    onTriggerAuxClick(
      action: TVueTableActionInfo,
      href: string | undefined,
      event: MouseEvent,
    ): void {
      if (href === undefined || isLinkTrigger(action, href) || event.button !== 1) return;
      event.preventDefault();
      openNewTab(action);
    },
  };
}

/** The table's `preferredId` (empty before its definition loads). */
export function preferredIdOf(state: ReactiveTableState): readonly string[] {
  return state.tableDef.value?.preferredId ?? [];
}

/** Context for prompt-text substitution. */
export interface PromptCtx {
  /** Identifier objects for the targeted rows (in invocation order). `length` doubles as the row count for `$N` and singular/plural selection (unless `count` is set). */
  identifiers: Record<string, unknown>[];
  /** The table's `preferredId` — the fields a non-delegated action's identifiers keep. */
  preferredId: readonly string[];
  /**
   * The selection is a query selection: run the action on every row matching
   * this query instead of on `identifiers` (empty then). `triggerAction`
   * counts the rows first and confirms with that count.
   */
  target?: ActionSelectionTarget;
  /** Row count for `$N` and singular/plural when it is not `identifiers.length` (a query target). */
  count?: number;
}

/** Row count a prompt speaks about — `count` when set, else the identifiers. */
function countOf(ctx: PromptCtx): number {
  return ctx.count ?? ctx.identifiers.length;
}

/**
 * Run `state.prompt()` if the action declares a `promptText`. Resolves
 * `true` on accept, or `true` immediately when no prompt is needed.
 *
 * `promptText` may be a string or `[singular, plural]` tuple. Tuple form
 * picks `singular` when there is at most one identifier, `plural` otherwise.
 * Substitutions:
 * - `$1` → the first row as the action dialog names it
 *   (`state.identifierText`: its key, arranged with its label)
 * - `$N` → the row count (`ctx.count`, else `ctx.identifiers.length`)
 *
 * A query-targeted run (`ctx.target`) is always confirmed: an action without
 * a `promptText` asks "Run “{label}” on {N} rows?".
 */
export async function confirmAction(
  state: ReactiveTableState,
  action: TVueTableActionInfo,
  ctx: PromptCtx,
): Promise<boolean> {
  const raw = action.promptText;
  const count = countOf(ctx);
  if (!raw) {
    if (!ctx.target) return true;
    return state.prompt(targetPrompt(action, count), { scope: intentToScope(action.intent) });
  }
  const template = Array.isArray(raw) ? (count <= 1 ? raw[0]! : raw[1]!) : raw;
  const first = ctx.identifiers[0];
  const message = substitute(template, first ? state.identifierText(first) : "", count);
  return state.prompt(message, { scope: intentToScope(action.intent) });
}

/** Substitute `$1` (the first row's text) and `$N` (the row count) into a prompt-text template. */
export function substitute(template: string, first: string, count: number): string {
  return template.replace(/\$1/g, () => first).replace(/\$N/g, () => String(count));
}

/** `N row(s)`. */
export function rowsLabel(count: number, t: UiT = getUiTexts().t): string {
  return t(count === 1 ? "UI_TABLE_ROWS_ONE" : "UI_TABLE_ROWS", { count });
}

/** Default confirmation of a query-targeted run without a `promptText`. */
function targetPrompt(action: TVueTableActionInfo, count: number): string {
  return getUiTexts().t("UI_ACTION_RUN_ON", {
    action: action.label || action.name,
    rows: rowsLabel(count),
  });
}

/**
 * What the current selection targets: a query selection's query, minus the
 * excluded rows' identifiers; else the selected rows' identifiers, and the
 * row when exactly one is selected. Built from `identifierFields`.
 */
export function selectionTarget(
  state: ReactiveTableState,
): Pick<ActionTriggerOpts, "row" | "ids" | "target"> {
  const fields = identifierFieldsOf(state.tableDef.value);
  const q = state.querySelection.value;
  if (q) return { target: { ...q.query, exclude: collectIdentifiers(state, q.excluded, fields) } };
  const selected = state.selectedRows.value;
  return {
    ids: collectIdentifiers(state, selected, fields),
    row: selected.length === 1 ? state.rowOf(selected[0]) : undefined,
  };
}

/**
 * What a trigger acts on: `opts` as given, or — when they name no `row`,
 * `ids` or `target` — the current selection for a row or rows action
 * (a table action takes none). Shared by `state.actions.trigger` and `href`.
 */
export function triggerScope(
  state: ReactiveTableState,
  action: TVueTableActionInfo,
  opts: ActionTriggerOpts,
): ActionTriggerOpts {
  if (opts.row || opts.ids || opts.target || action.level === "table") return opts;
  return { ...opts, ...selectionTarget(state) };
}

/**
 * The identifiers a trigger targets: `ids`, else the `row`'s (built from
 * `identifierFields`).
 */
export function targetIdentifiers(
  state: ReactiveTableState,
  { row, ids }: Pick<ActionTriggerOpts, "row" | "ids">,
): Record<string, unknown>[] {
  if (ids) return ids;
  return row ? collectIdentifiers(state, [row], identifierFieldsOf(state.tableDef.value)) : [];
}

/**
 * `state.actions.trigger` — the user-initiated run of `action`, on what
 * {@link triggerScope} gives (the current selection by default). A disabled
 * action (`disabledReason`) never runs: this is the choke point every stock
 * trigger and a custom UI funnel through (the other is `state.actions.href`,
 * which gives it no link to follow). `newTab` confirms, then opens the
 * action's link — never on a query target (a link carries no query). A table
 * action ignores a `target`; a row or rows action without a query target is
 * refused one. A query `target` first counts the matching rows
 * (`state.actions.countTarget` — a failure settles as the action's error
 * result) and asks with that count; the run then expects it, so a set that
 * changed in between is re-confirmed once with its new count instead of
 * silently run. An action with an `inputForm` opens the form dialog (the
 * form IS the confirm surface, so `promptText` is ignored); any other runs
 * `confirmAction()`. Cancelling either dialog short-circuits.
 */
export async function triggerAction(
  state: ReactiveTableState,
  action: TVueTableActionInfo,
  given: ActionTriggerOpts = {},
): Promise<ActionResult | undefined> {
  if (isActionDisabled(action)) return undefined;
  const opts = triggerScope(state, action, given);
  const { event, row } = opts;
  // A table action runs on the table, whatever is selected.
  const selection = action.level === "table" ? undefined : opts.target;
  let ctx: PromptCtx = {
    identifiers: targetIdentifiers(state, opts),
    preferredId: preferredIdOf(state),
    target: selection,
  };
  if (opts.newTab) {
    if (selection) return undefined;
    const href = state.actions.href(action, opts);
    if (href === undefined || !(await confirmAction(state, action, ctx))) return undefined;
    // Navigate URLs can be external — sever the opener link so the new tab
    // can't reach back into the app (`window.opener`) and sends no referrer.
    window.open(href, "_blank", "noopener,noreferrer");
    return undefined;
  }
  let pk: Record<string, unknown> | Record<string, unknown>[] | undefined;
  let invokeOpts: InvokeOpts = { event, row };
  if (selection) {
    if (!action.queryTarget) return undefined;
    const exclude = excludeIdentifiers(action, selection.exclude, ctx.preferredId);
    const target: ActionQueryTarget = {
      filter: selection.filter as ActionQueryTarget["filter"],
      search: selection.search,
      index: selection.index,
      exclude: exclude.length > 0 ? exclude : undefined,
    };
    const matched = await state.actions.countTarget(action, target, event);
    if (matched === undefined) return undefined;
    ctx = { ...ctx, identifiers: [], count: matched };
    invokeOpts = {
      event,
      target,
      expectCount: matched,
      confirmTargetChange: (now) =>
        state.prompt(
          getUiTexts().t("UI_ACTION_TARGET_CHANGED", { question: targetPrompt(action, now) }),
          { scope: intentToScope(action.intent) },
        ),
    };
  } else {
    pk = pkForLevel(action.level, actionIdentifiers(action, ctx.identifiers, ctx.preferredId));
  }
  if (action.inputForm) {
    // The dialog runs the action, so it can stay open when the run is refused. No `invokeOnce`:
    // each form is submitted once at a time (`actionForm.busy`), and another one may hold
    // another input.
    const run = (input: unknown) => state.actions.invoke(action, pk, { ...invokeOpts, input });
    let ran: Promise<ActionResult | undefined> | undefined;
    const input = await state.requestActionInput(action, ctx, (value) => (ran = run(value)));
    return ran ?? (input === null ? undefined : run(input));
  }
  if (!(await confirmAction(state, action, ctx))) return undefined;
  return invokeOnce(state, action, pk, invokeOpts);
}

/** The runs under way per table: action name and what it runs on. */
const inFlight = new WeakMap<TableActionsState, Set<string>>();

/** Invokes the action unless the same one is already running on the same rows (a double click). */
async function invokeOnce(
  state: ReactiveTableState,
  action: TVueTableActionInfo,
  pk: Record<string, unknown> | Record<string, unknown>[] | undefined,
  opts: InvokeOpts,
): Promise<ActionResult | undefined> {
  let running = inFlight.get(state.actions);
  if (!running) inFlight.set(state.actions, (running = new Set()));
  const key = stableValueKey([action.name, pk ?? null, opts.target ?? null]);
  if (running.has(key)) return undefined;
  running.add(key);
  try {
    return await state.actions.invoke(action, pk, opts);
  } finally {
    running.delete(key);
  }
}

/**
 * Pick the `pk` argument to forward to `state.actions.invoke` based on the
 * action's level. `'table'` → `undefined`; `'row'` → first identifier;
 * `'rows'` → full array.
 */
export function pkForLevel(
  level: ActionLevel,
  ids: Record<string, unknown>[],
): Record<string, unknown> | Record<string, unknown>[] | undefined {
  if (level === "table") return undefined;
  if (level === "row") return ids[0];
  return ids;
}

/**
 * Inverse of `pkForLevel`: shape the `ids[]` surfaced by the `@action` emit
 * from the `pk` value passed to `invoke`.
 */
export function idsForAction(
  level: ActionLevel,
  pk: Record<string, unknown> | Record<string, unknown>[] | undefined,
): Record<string, unknown>[] {
  if (level === "table") return [];
  if (level === "rows") return Array.isArray(pk) ? pk : pk === undefined ? [] : [pk];
  return pk === undefined ? [] : [pk as Record<string, unknown>];
}
