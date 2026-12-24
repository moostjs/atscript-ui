import {
  useCallback,
  useMemo,
  useState,
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type PointerEvent,
} from "react";
import { useSame } from "@atscript/react-form/internal";
import { useAsUnitTexts, useUnit } from "@atscript/react-form/reactivity";
import {
  actionMenuItems,
  createActionsToolbar,
  createRowActions,
  type ActionMenuItem,
  type ActionResult,
  type ActionsLevel,
  type ResolvedToolbar,
  type ReactiveTableState,
  type RowActionsView,
} from "@atscript/ui-core/table";
import {
  ariaDisabled,
  ariaLabelFor,
  createMenuItemGestures,
  isLinkTrigger,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { computed, shallowRef } from "@atscript/ui-core/reactivity";
import { useCore, useCoreState } from "./context";
import { asCoreEvent, forReact, type AsTableEvent } from "../events";
import { keptRef } from "./keep-same";
import { useView } from "./plain";
import { useHeldRows } from "./row-functions";
import type { AsRow, AsTableHandle } from "./table-types";
import { useLatest } from "./use-latest";

/** What the buttons and the menu of a group of actions do. */
export interface AsActionTriggers {
  /** Runs an action: it asks, shows its form, follows its link. `undefined`: nothing ran. */
  trigger: (action: TTableActionInfo, event?: AsTableEvent) => Promise<ActionResult | undefined>;
  /** Asks, then opens the action's link in a new tab. */
  openNewTab: (action: TTableActionInfo) => void;
  /** The action's link; `undefined` when it has none. Throws what `href` of the action throws. */
  hrefFor: (action: TTableActionInfo) => string | undefined;
  /**
   * The items of a menu that is open: the actions of each group that has some, with their links. An
   * action whose `href` throws has none; when it is nothing but a link, it is left out.
   */
  menuItems: (groups: readonly (readonly TTableActionInfo[])[]) => ActionMenuItem[][];
  /**
   * For the click on an action's button or link. On a link (`<a href>`) a plain click runs the
   * action and any other is the browser's; on a button Ctrl or Cmd opens the link in a new tab.
   */
  onTriggerClick: (action: TTableActionInfo, href: string | undefined, event: MouseEvent) => void;
  /** For its `onAuxClick`: a middle click on a button opens the link in a new tab. */
  onTriggerAuxClick: (
    action: TTableActionInfo,
    href: string | undefined,
    event: MouseEvent,
  ) => void;
}

export interface UseAsRowActionsOptions {
  row?: AsRow | undefined;
  /** The row's identifier. Default: built from the row. */
  pk?: Record<string, unknown> | undefined;
  /** Exactly these actions, without the row's gate and the screen's `rowActions`. */
  actions?: TTableActionInfo[] | undefined;
}

export interface UseAsRowActionsReturn extends AsActionTriggers {
  /** The actions of the row, sorted for a cell. */
  view: RowActionsView;
  /** Whether the menu is open. It closes when the cell shows another row. */
  isOpen: boolean;
  setOpen: (open: boolean) => void;
}

const useMenuItems = (state: ReactiveTableState, hrefFor: AsActionTriggers["hrefFor"]) =>
  useCallback<AsActionTriggers["menuItems"]>(
    (groups) => actionMenuItems(state, groups, hrefFor),
    [state, hrefFor],
  );

/** The actions of one row, for its cell: a button when there is one, a menu for more. */
export function useAsRowActions(
  options: UseAsRowActionsOptions,
  table?: AsTableHandle,
): UseAsRowActionsReturn {
  const { row } = options;
  const pk = useSame(options.pk);
  const own = useSame(options.actions);
  const { state, functions, own: ownRows } = useCore("useAsRowActions", table);
  useHeldRows(
    functions,
    useMemo(() => row && [row], [row]),
    !!ownRows,
  );
  const actions = useUnit(
    (live) => {
      const open = shallowRef(false);
      const setOpen = (next: boolean) => {
        open.value = next;
      };
      const unit = createRowActions(state, {
        row: () => live.row,
        pk: () => live.pk,
        actions: () => live.actions,
        onRowChange: () => setOpen(false),
      });
      const { view: _view, hrefFor: _hrefFor, ...rest } = unit;
      return { ...rest, isOpen: open, setOpen };
    },
    { row, pk, actions: own },
    [state],
  );
  // Those of this render's row: right at once, and no reason to render again.
  const ofRow = useMemo(() => {
    const { view, hrefFor } = createRowActions(state, {
      row: () => row,
      pk: () => pk,
      actions: () => own,
      onRowChange: () => {},
    });
    return { view: keptRef(view), hrefFor };
  }, [state, row, pk, own]);
  const shown = useView(ofRow, [], ["hrefFor"]);
  const menuItems = useMenuItems(state, shown.hrefFor);
  return forReact({ ...useView(actions), ...shown, menuItems });
}

export interface UseAsActionsToolbarOptions {
  /**
   * What the toolbar acts on. `"auto"` (default) follows the selection: the table with none, the
   * row with one, all of them with more.
   */
  level?: ActionsLevel | "auto" | undefined;
}

export interface UseAsActionsToolbarReturn extends AsActionTriggers {
  /** The actions for what is selected now, the default one apart. */
  resolved: ResolvedToolbar;
  /** There is one at least. */
  hasAny: boolean;
  /** The names of the actions that are running. */
  running: ReadonlySet<string>;
  isRunning: (action: TTableActionInfo | undefined) => boolean;
  /** An action of the menu is running. */
  menuBusy: boolean;
  /** Accessible name of an action's button: it says when the action is running. */
  triggerLabel: (action: TTableActionInfo) => string;
  /** What a screen reader is told of the actions: for an element with `role="status"`. */
  liveMessage: string;
}

/** The actions for the table or for what is selected, for a toolbar. */
export function useAsActionsToolbar(
  options: UseAsActionsToolbarOptions = {},
  table?: AsTableHandle,
): UseAsActionsToolbarReturn {
  const state = useCoreState("useAsActionsToolbar", table);
  const { t } = useAsUnitTexts();
  const toolbar = useUnit(
    (live) => {
      const unit = createActionsToolbar(state, { level: () => live.level ?? "auto", t });
      const kept = keptRef(unit.resolved);
      // Its row is one of the app, which may tell it by identity: always the last one.
      const resolved = computed(() => {
        const shown = { ...kept.value };
        const row = { enumerable: true, get: () => unit.resolved.value.row };
        return "row" in shown ? Object.defineProperty(shown, "row", row) : shown;
      });
      return { ...unit, resolved, running: state.actions.invoking };
    },
    options,
    [state, t],
  );
  const own = useView(toolbar, ["isRunning", "triggerLabel"], ["hrefFor"]);
  return forReact({ ...own, menuItems: useMenuItems(state, own.hrefFor) });
}

/** The handlers of a button or a link that runs `action`. */
export function actionTriggerProps(
  triggers: Pick<AsActionTriggers, "onTriggerClick" | "onTriggerAuxClick">,
  action: TTableActionInfo,
  href: string | undefined,
) {
  return {
    onClick: (event: MouseEvent) => triggers.onTriggerClick(action, href, event),
    onAuxClick: (event: MouseEvent) => triggers.onTriggerAuxClick(action, href, event),
  };
}

export interface UseAsActionItemOptions {
  action: TTableActionInfo;
  /** The action's link, of `hrefFor`. */
  href: string | undefined;
  /** Runs the action: `trigger`. The click is there for a choice by key too. */
  onSelect: (action: TTableActionInfo, event?: MouseEvent) => void;
  /** Asks, then opens the link in a new tab. */
  onNewTab: (action: TTableActionInfo) => void;
}

export interface UseAsActionItemReturn {
  /** `true`: render an `<a>`, which opens in a new tab as any link does. */
  isLink: boolean;
  /** For the element. */
  itemProps: ComponentPropsWithoutRef<"a">;
  /** For `onSelect` of the menu item around it, of Radix: with its event. */
  onSelect: (event: Event) => void;
}

/** One action in a menu. */
export function useAsActionItem(options: UseAsActionItemOptions): UseAsActionItemReturn {
  const { action, href } = options;
  const latest = useLatest(options);
  const [gestures] = useState(() => {
    // The menu's own event comes from a click on the item, by key too, and says nothing of it.
    let click: MouseEvent | undefined;
    const item = createMenuItemGestures({
      action: () => latest.current.action,
      href: () => latest.current.href,
      onSelect: () => latest.current.onSelect(latest.current.action, click),
      onNewTab: () => latest.current.onNewTab(latest.current.action),
    });
    return {
      ...item,
      onClick(event: MouseEvent) {
        click = event;
      },
      onSelect(event: Event) {
        // The browser does not follow the link. Not in `onClick`: Radix hears of the click after it,
        // and does not choose an item whose click has its default prevented by then.
        if (click) item.onClick(asCoreEvent(click));
        item.onSelect(event);
      },
    };
  });
  const isLink = isLinkTrigger(action, href);
  return {
    isLink,
    itemProps: {
      href: isLink ? href : undefined,
      "aria-label": ariaLabelFor(action),
      "aria-disabled": ariaDisabled(action),
      onPointerDown: (event: PointerEvent) => gestures.onPointerdown(asCoreEvent(event)),
      onClick: (event: MouseEvent) => gestures.onClick(event),
      onAuxClick: (event: MouseEvent) => gestures.onAuxclick(asCoreEvent(event)),
    },
    onSelect: (event) => gestures.onSelect(event),
  };
}
