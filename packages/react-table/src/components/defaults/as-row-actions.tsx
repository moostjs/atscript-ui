import type { MouseEvent } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { actionTriggerProps, useAsRowActions } from "../../hooks";
import { ActionItems, type ActionClasses } from "../internal/action-items";
import { AsMenu } from "../internal/as-menu";
import type { AsRowActionsProps } from "../types";

const CLASSES: ActionClasses = {
  item: "as-row-actions-menu-item",
  icon: "as-row-actions-menu-item-icon",
  label: "as-row-actions-menu-item-label",
  reason: "as-row-actions-menu-item-reason",
  separator: "as-row-actions-menu-separator",
  intents: {
    positive: "as-row-actions-intent-positive",
    negative: "as-row-actions-intent-negative",
    warning: "as-row-actions-intent-warning",
    primary: "as-row-actions-intent-primary",
    secondary: "as-row-actions-intent-secondary",
  },
};

/** The click is the button's, not the row's. */
const only = (run: (event: MouseEvent) => void) => (event: MouseEvent) => {
  event.stopPropagation();
  run(event);
};

/** The cell with a row's actions: a button for one, a menu for more. */
export function AsRowActions({ row, pk, actions, cellProps }: AsRowActionsProps) {
  const { t } = useAsLocale();
  const own = useAsRowActions({ row, pk, actions });
  const { view, isOpen, setOpen } = own;
  const { single, singleHref, trigger } = view;
  const className = cx("as-row-actions", cellProps?.className);
  // An empty cell keeps the widths of the columns.
  if (view.total === 0) return <td {...cellProps} className={className} />;
  let button = (
    <button
      type="button"
      className="as-row-actions-btn as-row-actions-more"
      aria-label={t("UI_TABLE_ROW_ACTIONS")}
      title={t("UI_TABLE_ROW_ACTIONS")}
      onClick={(event) => event.stopPropagation()}
    >
      <span className="as-row-actions-btn-icon i-as-menu" aria-hidden="true" />
    </button>
  );
  if (single && trigger) {
    const Element = trigger.tag;
    const { onClick, onAuxClick } = actionTriggerProps(own, single, singleHref);
    button = (
      <Element
        {...(trigger.attrs as object)}
        className={cx(
          "as-row-actions-btn",
          !single.icon && "as-row-actions-btn-labelled",
          single.intent && CLASSES.intents[single.intent],
        )}
        data-default={single === view.default || undefined}
        onClick={only(onClick)}
        onAuxClick={only(onAuxClick)}
      >
        {single.icon ? (
          <span className={cx("as-row-actions-btn-icon", single.icon)} aria-hidden="true" />
        ) : (
          <span className="as-row-actions-btn-label">{single.label || single.name}</span>
        )}
      </Element>
    );
  }
  return (
    <td {...cellProps} className={className}>
      <AsMenu
        open={isOpen}
        onOpenChange={setOpen}
        className="as-row-actions-menu"
        align="end"
        trigger={button}
        // The only action runs by its button. One that is not available says why in the menu.
        off={single && !single.disabledReason}
      >
        <ActionItems
          groups={view.menuGroups}
          defaultAction={single ? undefined : view.default}
          classes={CLASSES}
          menuItems={own.menuItems}
          onSelect={(action, event) => void own.trigger(action, event)}
          onNewTab={own.openNewTab}
        />
      </AsMenu>
    </td>
  );
}
