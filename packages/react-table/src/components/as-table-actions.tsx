import { useState, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { TTableActionInfo } from "@atscript/ui-table";
import { cx } from "../class-names";
import {
  actionTriggerProps,
  useAsActionsToolbar,
  type UseAsActionsToolbarOptions,
  type UseAsActionsToolbarReturn,
} from "../hooks";
import { ActionItems, type ActionClasses } from "./internal/action-items";
import { AsMenu } from "./internal/as-menu";

const CLASSES: ActionClasses = {
  item: "as-table-actions-menu-item",
  icon: "as-table-actions-menu-item-icon",
  label: "as-table-actions-menu-item-label",
  reason: "as-table-actions-menu-item-reason",
  separator: "as-table-actions-menu-separator",
  intents: {
    positive: "as-table-actions-intent-positive",
    negative: "as-table-actions-intent-negative",
    warning: "as-table-actions-intent-warning",
    primary: "as-table-actions-intent-primary",
    secondary: "as-table-actions-intent-secondary",
  },
};

export interface AsTableActionsProps extends UseAsActionsToolbarOptions {
  /** The buttons, in place of ours: what `useAsActionsToolbar` returns. */
  children?: ((actions: UseAsActionsToolbarReturn) => ReactNode) | undefined;
  /** What the button of the default action shows. */
  renderButton?: ((action: TTableActionInfo) => ReactNode) | undefined;
  /** What an action in the menu shows. */
  renderMenuItem?: ((action: TTableActionInfo) => ReactNode) | undefined;
}

/** The actions for the table or for its selected rows: the default one as a button, a menu for the others. */
export function AsTableActions(props: AsTableActionsProps) {
  const { level, children, renderButton, renderMenuItem } = props;
  const { t } = useAsLocale();
  const actions = useAsActionsToolbar({ level });
  const [open, setOpen] = useState(false);
  const { resolved, hasAny, menuBusy, liveMessage } = actions;
  const { otherActions, trailingRowActions } = resolved;
  if (!hasAny) return null;
  return (
    <span className="as-table-actions">
      {children ? (
        children(actions)
      ) : (
        <>
          <DefaultAction actions={actions} render={renderButton} />
          {otherActions.length + trailingRowActions.length > 0 && (
            <AsMenu
              open={open}
              onOpenChange={setOpen}
              className="as-table-actions-menu"
              align="end"
              trigger={
                <button
                  type="button"
                  className="as-table-actions-more"
                  aria-label={t(
                    menuBusy ? "UI_TABLE_MORE_ACTIONS_RUNNING" : "UI_TABLE_MORE_ACTIONS",
                  )}
                  title={t("UI_TABLE_MORE_ACTIONS")}
                  aria-busy={menuBusy || undefined}
                >
                  <span className="i-as-menu" aria-hidden="true" />
                </button>
              }
            >
              <ActionItems
                groups={[otherActions, trailingRowActions]}
                classes={CLASSES}
                menuItems={actions.menuItems}
                onSelect={(action, event) => void actions.trigger(action, event)}
                onNewTab={actions.openNewTab}
                renderItem={renderMenuItem}
              />
            </AsMenu>
          )}
        </>
      )}
      <span className="as-sr-only" role="status" aria-live="polite">
        {liveMessage}
      </span>
    </span>
  );
}

function DefaultAction(props: {
  actions: UseAsActionsToolbarReturn;
  render: AsTableActionsProps["renderButton"];
}) {
  const { actions, render } = props;
  const [open, setOpen] = useState(false);
  const { defaultAction: action, defaultHref, defaultTrigger } = actions.resolved;
  if (!action || !defaultTrigger) return null;
  const Element = defaultTrigger.tag;
  const button = (
    <Element
      {...(defaultTrigger.attrs as object)}
      {...actionTriggerProps(actions, action, defaultHref)}
      className={cx("as-table-actions-btn", action.intent && CLASSES.intents[action.intent])}
      data-default=""
      aria-label={actions.triggerLabel(action)}
      aria-busy={actions.isRunning(action) || undefined}
    >
      {render ? (
        render(action)
      ) : (
        <>
          {action.icon && (
            <span className={cx("as-table-actions-btn-icon", action.icon)} aria-hidden="true" />
          )}
          <span className="as-table-actions-btn-label">{action.label || action.name}</span>
        </>
      )}
    </Element>
  );
  return (
    <AsMenu
      open={open}
      onOpenChange={setOpen}
      className="as-table-actions-menu"
      align="end"
      trigger={button}
      // One that is not available says why in a menu.
      off={!action.disabledReason}
    >
      <ActionItems
        groups={[[action]]}
        classes={CLASSES}
        menuItems={actions.menuItems}
        onSelect={(one, event) => void actions.trigger(one, event)}
        onNewTab={actions.openNewTab}
      />
    </AsMenu>
  );
}
