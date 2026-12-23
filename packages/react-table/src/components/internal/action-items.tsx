import { Fragment, type MouseEvent, type ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import type { TTableActionInfo } from "@atscript/ui-table";
import { cx } from "../../class-names";
import { useAsActionItem } from "../../hooks";

/** The names of a menu with actions: each surface has its own. */
export interface ActionClasses {
  item: string;
  icon: string;
  label: string;
  reason: string;
  separator: string;
  intents: Readonly<Record<string, string>>;
}

export interface ActionItemsProps {
  groups: TTableActionInfo[][];
  /** Marked as the default one. */
  defaultAction?: TTableActionInfo;
  classes: ActionClasses;
  hrefFor: (action: TTableActionInfo) => string | undefined;
  onSelect: (action: TTableActionInfo, event?: MouseEvent) => void;
  onNewTab: (action: TTableActionInfo) => void;
  /** In place of icon and label. */
  renderItem?: (action: TTableActionInfo) => ReactNode;
}

/** Actions as the items of a menu, a line between the groups. */
export function ActionItems({ groups, defaultAction, hrefFor, ...item }: ActionItemsProps) {
  const { classes } = item;
  return groups
    .filter((group) => group.length > 0)
    .map((group, index) => (
      <Fragment key={index}>
        {index > 0 && <DropdownMenu.Separator className={classes.separator} />}
        {group.map((action, i) => (
          <ActionItem
            key={`${action.name}-${i}`}
            {...item}
            action={action}
            href={hrefFor(action)}
            isDefault={action === defaultAction}
          />
        ))}
      </Fragment>
    ));
}

interface ActionItemProps extends Omit<ActionItemsProps, "groups" | "defaultAction" | "hrefFor"> {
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
