import { getNumberFormat, getUiTexts, stableValueKey } from "@atscript/ui";
import {
  actionIdentifiers,
  excludeIdentifiers,
  extractIdentifier,
  identifierFieldsOf,
  intentToScope,
  isActionDisabled,
  isLinkTrigger,
  isModClick,
  isPlainLeftClick,
  pkForLevel,
  REMOVE_PROCESSOR,
  rowsLabel,
  substitute,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { isOffline } from "../network";
import { needsServer } from "./actions";
import type {
  ActionQueryTarget,
  ActionResult,
  ActionSelectionTarget,
  ActionTriggerOpts,
  InvokeOpts,
  ReactiveTableState,
  TableActionsState,
} from "./types";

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

/** See {@link createNavigateGestures}. */
export interface NavigateGestures {
  trigger: (
    action: TTableActionInfo,
    event?: KeyboardEvent | MouseEvent,
  ) => Promise<ActionResult | undefined>;
  /** Confirm → open the action's link in a new tab. */
  openNewTab: (action: TTableActionInfo) => void;
  /** The action's link for the surface's row(s) — `state.actions.href`. */
  hrefFor: (action: TTableActionInfo) => string | undefined;
  /**
   * Unified primary-trigger click. Anchor mode intercepts ONLY plain left
   * clicks (preventDefault + `trigger`) and yields modified clicks to
   * native anchor behaviour; button mode sends cmd/ctrl-click on a
   * promptText navigate action (`href` present while not an anchor)
   * through confirm → new tab, everything else through `trigger`.
   */
  onTriggerClick: (action: TTableActionInfo, href: string | undefined, event: MouseEvent) => void;
  /**
   * Middle click on a promptText navigate button → confirm → new tab.
   * Anchors skip this — the browser's native middle-click handles them.
   */
  onTriggerAuxClick: (
    action: TTableActionInfo,
    href: string | undefined,
    event: MouseEvent,
  ) => void;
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
): NavigateGestures {
  function trigger(action: TTableActionInfo, event?: KeyboardEvent | MouseEvent) {
    return state.actions.trigger(action, { ...opts(), event });
  }
  function openNewTab(action: TTableActionInfo): void {
    void state.actions.trigger(action, { ...opts(), newTab: true });
  }
  return {
    trigger,
    openNewTab,
    hrefFor: (action) => state.actions.href(action, opts()),
    onTriggerClick(action, href, event) {
      if (isLinkTrigger(action, href)) {
        if (!isPlainLeftClick(event)) return;
        event.preventDefault();
      } else if (href !== undefined && isModClick(event)) {
        openNewTab(action);
        return;
      }
      void trigger(action, event);
    },
    onTriggerAuxClick(action, href, event) {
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
 * - `$N` → the row count (`ctx.count`, else `ctx.identifiers.length`), as digits; with the
 *   separators of the user in our own question before a delete
 *
 * A query-targeted run (`ctx.target`) is always confirmed: an action without
 * a `promptText` asks "Run “{label}” on {N} rows?".
 */
export async function confirmAction(
  state: ReactiveTableState,
  action: TTableActionInfo,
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
  const { t, formatLocale } = getUiTexts();
  const isOurs = action.processor === REMOVE_PROCESSOR && template === t("UI_ACTION_DELETE_MANY");
  const shown = isOurs ? getNumberFormat(formatLocale(), {}).format(count) : count;
  const message = substitute(template, first ? state.identifierText(first) : "", shown);
  return state.prompt(message, { scope: intentToScope(action.intent) });
}

/** Default confirmation of a query-targeted run without a `promptText`. */
function targetPrompt(action: TTableActionInfo, count: number): string {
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
  action: TTableActionInfo,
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
  action: TTableActionInfo,
  given: ActionTriggerOpts = {},
): Promise<ActionResult | undefined> {
  // Also one of a list the app has given.
  if (isActionDisabled(action) || (isOffline() && needsServer(action))) return undefined;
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
  action: TTableActionInfo,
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
