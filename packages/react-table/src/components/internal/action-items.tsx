import { Fragment, type MouseEvent, type ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import type { TTableActionInfo } from "@atscript/ui-table";
import { cx } from "../../class-names";
import { useAsActionItem, type AsActionTriggers } from "../../hooks";

/** The names of a menu with actions: each surface has its own. */
export interface ActionClasses {
  item: string;
  icon: string;
  label: string;
  reason: string;
  separator: string;
  intents: Readonly<Record<string, string>>;
}

/** The menu of a row, and of what looks like it. */
export const ROW_ACTION_CLASSES: ActionClasses = {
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

export interface ActionItemsProps {
  groups: TTableActionInfo[][];
  /** Marked as the default one. */
  defaultAction?: TTableActionInfo;
  classes: ActionClasses;
  menuItems: AsActionTriggers["menuItems"];
  onSelect: (action: TTableActionInfo, event?: MouseEvent) => void;
  onNewTab: (action: TTableActionInfo) => void;
  /** In place of icon and label. */
  renderItem?: (action: TTableActionInfo) => ReactNode;
}

/** Actions as the items of a menu, a line between the groups. */
export function ActionItems({ groups, defaultAction, menuItems, ...item }: ActionItemsProps) {
  const { classes } = item;
  return menuItems(groups).map((items, index) => (
    <Fragment key={index}>
      {index > 0 && <DropdownMenu.Separator className={classes.separator} />}
      {items.map(({ action, href }, i) => (
        <ActionItem
          key={`${action.name}-${i}`}
          {...item}
          action={action}
          href={href}
          isDefault={action === defaultAction}
        />
      ))}
    </Fragment>
  ));
}

interface ActionItemProps extends Omit<ActionItemsProps, "groups" | "defaultAction" | "menuItems"> {
  action: TTableActionInfo;
  href: string | undefined;
  isDefault: boolean;
}

function ActionItem(props: ActionItemProps) {
  const { action, classes, isDefault, renderItem } = props;
  const { isLink, itemProps, onSelect } = useAsActionItem(props);
  const Element = isLink ? "a" : "div";
  return (
    <DropdownMenu.Item asChild onSelect={onSelect}>
      <Element
        {...(itemProps as object)}
        className={cx(classes.item, action.intent && classes.intents[action.intent])}
        data-default={isDefault || undefined}
      >
        {renderItem ? (
          renderItem(action)
        ) : (
          <>
            {action.icon && <span className={cx(classes.icon, action.icon)} aria-hidden="true" />}
            <span className={classes.label}>
              {action.label || action.name}
              {action.disabledReason && (
                <span className={classes.reason}>{action.disabledReason}</span>
              )}
            </span>
          </>
        )}
      </Element>
    </DropdownMenu.Item>
  );
}
