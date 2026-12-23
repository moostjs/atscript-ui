import { useState, type ComponentPropsWithoutRef, type MouseEvent, type PointerEvent } from "react";
import { useAsUnitTexts } from "@atscript/react-form/locale";
import { useUnit } from "@atscript/react-form/reactivity";
import {
  createActionsToolbar,
  createRowActions,
  type ActionsLevel,
  type NavigateGestures,
} from "@atscript/ui-core/table";
import {
  ariaDisabled,
  ariaLabelFor,
  createMenuItemGestures,
  isLinkTrigger,
  type TTableActionInfo,
} from "@atscript/ui-table";
import { shallowRef } from "@atscript/ui-core/reactivity";
import { useCoreState } from "./context";
import { asCoreEvent } from "./native-event";
import { useView, type Plain } from "./plain";
import type { AsRow, AsTableHandle } from "./table-handle";
import { useLatest } from "./use-latest";

export interface UseAsRowActionsOptions {
  row?: AsRow | undefined;
  /** The row's identifier. Default: built from the row. */
  pk?: Record<string, unknown> | undefined;
  /** Exactly these actions, without the row's gate and the screen's `rowActions`. */
  actions?: TTableActionInfo[] | undefined;
}

/**
 * The actions of one row, for its cell: a button when there is one, a menu for more. `open` is that
 * of the menu, which closes when the cell shows another row.
 */
export function useAsRowActions(options: UseAsRowActionsOptions, table?: AsTableHandle) {
  const state = useCoreState("useAsRowActions", table);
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
      return { ...unit, open, setOpen };
    },
    options,
    [state],
  );
  return useView(actions, ["hrefFor"]);
}

export interface UseAsTableActionsOptions {
  /**
   * What the toolbar acts on. `"auto"` (default) follows the selection: the table with none, the
   * row with one, all of them with more.
   */
  level?: ActionsLevel | "auto" | undefined;
}

/** The actions for the table or for what is selected, for a toolbar. */
export function useAsTableActions(options: UseAsTableActionsOptions = {}, table?: AsTableHandle) {
  const state = useCoreState("useAsTableActions", table);
  const { t } = useAsUnitTexts();
  const toolbar = useUnit(
    (live) => ({
      ...createActionsToolbar(state, { level: () => live.level ?? "auto", t }),
      /** The names of the actions that are running. */
      running: state.actions.invoking,
    }),
    options,
    [state, t],
  );
  return useView(toolbar, ["hrefFor", "isRunning", "triggerLabel"]);
}

export type UseAsTableActionsReturn = ReturnType<typeof useAsTableActions>;

/** The handlers of a button or a link that runs `action`. */
export function actionTriggerProps(
  gestures: Pick<Plain<NavigateGestures>, "onTriggerClick" | "onTriggerAuxClick">,
  action: TTableActionInfo,
  href: string | undefined,
) {
  return {
    onClick: (event: MouseEvent) => gestures.onTriggerClick(action, href, asCoreEvent(event)),
    onAuxClick: (event: MouseEvent) => gestures.onTriggerAuxClick(action, href, asCoreEvent(event)),
  };
}

export interface UseAsActionItemOptions {
  action: TTableActionInfo;
  /** The action's link, of `hrefFor`. */
  href: string | undefined;
  onSelect: (action: TTableActionInfo, event: Event) => void;
  /** Asks, then opens the link in a new tab. */
  onNewTab: (action: TTableActionInfo) => void;
}

export interface UseAsActionItemReturn {
  /** `true`: render an `<a>`, which opens in a new tab as any link does. */
  isLink: boolean;
  /** For the element. */
  itemProps: ComponentPropsWithoutRef<"a">;
  /** For the menu item around it, of Radix. */
  onSelect: (event: Event) => void;
}

/** One action in a menu. */
export function useAsActionItem(options: UseAsActionItemOptions): UseAsActionItemReturn {
  const { action, href } = options;
  const latest = useLatest(options);
  const [gestures] = useState(() =>
    createMenuItemGestures({
      action: () => latest.current.action,
      href: () => latest.current.href,
      onSelect: (event) => latest.current.onSelect(latest.current.action, event),
      onNewTab: () => latest.current.onNewTab(latest.current.action),
    }),
  );
  const isLink = isLinkTrigger(action, href);
  return {
    isLink,
    itemProps: {
      href: isLink ? href : undefined,
      "aria-label": ariaLabelFor(action),
      "aria-disabled": ariaDisabled(action),
      onPointerDown: (event: PointerEvent) => gestures.onPointerdown(asCoreEvent(event)),
      onClick: (event: MouseEvent) => gestures.onClick(asCoreEvent(event)),
      onAuxClick: (event: MouseEvent) => gestures.onAuxclick(asCoreEvent(event)),
    },
    onSelect: (event) => gestures.onSelect(event),
  };
}
