import type { TDbActionInfo } from "@atscript/db-client";
import { navigateHrefFor } from "@atscript/ui";
import {
  isActionDisabled,
  localActionOf,
  rowActionGate,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { linkKindOf } from "../link-kind";
import type { ActionTriggerOpts, ReactiveTableState, ResolvedRowActions } from "./types";
import { preferredIdOf, targetIdentifiers, triggerScope } from "./trigger-action";

/**
 * `state.actions.href` — the render-time href of an action, mapped through
 * `state.resolveHref` (router base paths apply alike): a client-only
 * action's own `href(row)`, or a `processor: 'navigate'` action's `value`
 * with `$1` filled from the first targeted identifier (`ids[0]`, else the
 * row's; by default the selection's — `triggerScope`). `undefined` when no link is possible — any other action, one with
 * an `inputForm` (the dialog IS the interaction), a row action without a
 * computable identifier — so callers keep the plain button + `trigger`
 * path. Actions WITH `promptText` still get their href (the button's
 * mod/middle-click new-tab path needs it); whether to render an anchor is
 * the call site's `promptText` check. A disabled action has none — one of
 * the two disabled choke points (the other is `triggerAction`): no href
 * means no anchor, no new-tab gesture, nothing to follow. Nor has an address
 * that is a script, before or after `resolveHref`: a click with Ctrl, Cmd or
 * Shift is the browser's, which would run it.
 */
export function actionHref(
  state: ReactiveTableState,
  action: TTableActionInfo,
  given: Pick<ActionTriggerOpts, "row" | "ids"> = {},
): string | undefined {
  if (isActionDisabled(action)) return undefined;
  const target = triggerScope(state, action, given);
  const local = localActionOf(action);
  let href: string | undefined;
  if (local) {
    // An empty one leads nowhere.
    if (local.href && target.row !== undefined) href = local.href(target.row) || undefined;
  } else if (action.processor === "navigate" && !action.inputForm) {
    const id = targetIdentifiers(state, target)[0];
    href = navigateHrefFor(action as TDbActionInfo, id, preferredIdOf(state));
  }
  if (href === undefined || linkKindOf(href) === "script") return undefined;
  const shown = state.resolveHref(href);
  return linkKindOf(shown) === "script" ? undefined : shown;
}

/**
 * An action of the app that is nothing but a link, without one for this row (`href(row)` threw or
 * was empty or a script): it would do nothing, so it is not shown. A disabled one is, with its reason.
 */
export function isDeadLink(action: TTableActionInfo, href: string | undefined): boolean {
  return href === undefined && isOnlyLink(action) && !isActionDisabled(action);
}

function isOnlyLink(action: TTableActionInfo): boolean {
  const local = localActionOf(action);
  return local?.href !== undefined && !local.onInvoke;
}

/** An action in a menu, with its link. */
export interface ActionMenuItem {
  action: TTableActionInfo;
  href: string | undefined;
}

/**
 * The items of a menu, by group; a group without any is left out. An action whose link throws is an
 * item without one, which runs the action. A dead link has no item.
 */
export function actionMenuItems(
  state: Pick<ReactiveTableState, "askApp">,
  groups: readonly (readonly TTableActionInfo[])[],
  hrefFor: (action: TTableActionInfo) => string | undefined,
): ActionMenuItem[][] {
  const itemsOf = (action: TTableActionInfo): ActionMenuItem[] => {
    const plain = isOnlyLink(action) ? [] : [{ action, href: undefined }];
    const linked = () => {
      const href = hrefFor(action);
      return isDeadLink(action, href) ? [] : [{ action, href }];
    };
    return state.askApp("href", linked, plain);
  };
  return groups.map((group) => group.flatMap(itemsOf)).filter((items) => items.length > 0);
}

/** Whether nothing would be left in a menu of these groups: they have dead links alone. */
export function isDeadMenu(
  state: Pick<ReactiveTableState, "askApp">,
  groups: readonly (readonly TTableActionInfo[])[],
  hrefFor: (action: TTableActionInfo) => string | undefined,
): boolean {
  return (
    groups.every((group) => group.every(isOnlyLink)) &&
    actionMenuItems(state, groups, hrefFor).length === 0
  );
}

const EMPTY: TTableActionInfo[] = Object.freeze([]) as unknown as TTableActionInfo[];

/**
 * The row actions a surface renders for `row` — the one shared per-row
 * pipeline behind `<AsRowActions>`, the `<AsTableActions>` row level and the
 * Enter / double-click main-action fallback: the row's server gate
 * (`$actions` / `$disabledReasons`) and the root's `:row-actions` policy in a
 * single pass, plus the policy's app-owned `extra` actions. Pass
 * `withRows: false` to leave out the rows-level bucket.
 */
export function resolveRowActions(
  state: ReactiveTableState,
  row: Record<string, unknown> | undefined,
  opts?: { withRows?: boolean },
): ResolvedRowActions {
  const policy = state.rowActionsPolicy.value;
  const { actions } = state;
  const gated = policy.apply(
    {
      default: actions.default.row,
      others: actions.others.row,
      rows: opts?.withRows === false ? EMPTY : actions.rows,
    },
    rowActionGate(row),
  );
  return {
    default: gated.default,
    others: gated.others,
    rows: gated.rows,
    extra: policy.extra(row),
  };
}
