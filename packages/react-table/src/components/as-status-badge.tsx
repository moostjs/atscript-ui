import type { HTMLAttributes, ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { statusWords, type UiStatus } from "@atscript/ui-core/table";
import { cx } from "../class-names";
import { StatusIcon } from "./internal/status-icon";

export interface AsStatusBadgeProps extends HTMLAttributes<HTMLSpanElement> {
  status: UiStatus;
  /** Why it has this status: the tooltip, and what a screen reader says. */
  text?: string | undefined;
  /** The word. Default: `text`, else the name of the status. */
  children?: ReactNode;
}

/**
 * A word with the colour and the icon of a status: `<AsStatusBadge status="error">Overdue</AsStatusBadge>`.
 * Works anywhere on a page, with a table or without. Other attributes go to its element.
 */
export function AsStatusBadge({
  status,
  text,
  children,
  className,
  ...attributes
}: AsStatusBadgeProps) {
  const { t } = useAsLocale();
  const hasWord = children !== undefined && children !== null;
  return (
    <span
      title={text}
      {...attributes}
      className={cx("as-status-badge", className)}
      data-as-status={status}
    >
      <StatusIcon info={{ status, text: hasWord ? text : undefined }} />
      {hasWord ? children : statusWords({ status, text }, t)}
    </span>
  );
}
