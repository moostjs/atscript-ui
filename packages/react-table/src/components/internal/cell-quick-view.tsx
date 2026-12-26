import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { useAsQuickViewName, useCellStatus, useCellText } from "../../hooks";
import type { AsCellComponentProps } from "../types";
import { CellStatus } from "./cell-status";
import { markOurs } from "./own-cells";
import { StatusIcon } from "./status-icon";

/**
 * In place of a stock cell, for a column with a quick view. Loaded with the first one: other tables
 * have none of it. `data-as-name` and `data-as-name-box` are for the bubble with the whole of a name
 * that is cut off.
 */
export function CellQuickView(props: AsCellComponentProps) {
  const { row, column, cellProps } = props;
  const { t } = useAsLocale();
  const text = useCellText(row, column);
  const info = useCellStatus(row, column);
  const { isOffered, linkProps, buttonProps, isQuiet } = useAsQuickViewName(row, column);
  if (!isOffered) return <CellStatus {...props} />;
  const mark = isQuiet ? "" : undefined;
  const status = { "data-as-status": info?.status, title: info?.text };
  const name = (
    <>
      {info && <StatusIcon info={info} isAlone />}
      {text}
    </>
  );
  const label = t("UI_TABLE_QUICK_VIEW_OF", { name: text });
  const number = column.type === "number" && "as-cell-number as-cell-decimal";
  return (
    <td
      data-as-name-box={mark}
      {...cellProps}
      className={cx("as-cell-ref", number, cellProps.className)}
    >
      {linkProps ? (
        <span className="as-cell-ref-line">
          <a className="as-cell-ref-link" {...linkProps}>
            <span {...status} className={info && "as-cell-status"}>
              {name}
            </span>
          </a>
          <button className="as-cell-ref-info" aria-label={label} title={label} {...buttonProps}>
            <span className="i-as-info" aria-hidden="true" />
          </button>
        </span>
      ) : (
        <button className="as-cell-ref-btn" {...buttonProps}>
          <span
            {...status}
            className={cx("as-cell-ref-text", info && "as-cell-status")}
            data-as-name={mark}
          >
            {name}
          </span>
        </button>
      )}
    </td>
  );
}
markOurs([CellQuickView]);
