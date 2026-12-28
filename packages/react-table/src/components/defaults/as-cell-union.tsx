import { useAsLocale } from "@atscript/react-form/locale";
import { useCellItems, useCellText } from "../../hooks";
import { AsJsonPopover } from "../internal/as-json-popover";
import type { AsCellComponentProps } from "../types";

/** A cell with a value of any shape: a text, a list as chips, anything else as JSON on demand. */
export function AsCellUnion({ row, value, column, cellProps }: AsCellComponentProps) {
  const { t } = useAsLocale();
  const items = useCellItems(row, column);
  const text = useCellText(row, column);
  if (Array.isArray(value)) {
    if (value.length === 0) return <td {...cellProps} />;
    return (
      <td {...cellProps}>
        {items ? (
          <span className="as-cell-chips">
            {items.map((item, index) => (
              <span key={index} className="as-cell-chip">
                {item}
              </span>
            ))}
          </span>
        ) : (
          <AsJsonPopover
            value={value}
            label={t(value.length === 1 ? "UI_TABLE_VIEW_ITEMS_ONE" : "UI_TABLE_VIEW_ITEMS", {
              count: value.length,
            })}
          >
            <span className="as-cell-json-trigger-glyph">{"{}"}</span>
            <span className="as-cell-json-trigger-count">[{value.length}]</span>
          </AsJsonPopover>
        )}
      </td>
    );
  }
  if (value && typeof value === "object") {
    return (
      <td {...cellProps}>
        <AsJsonPopover value={value} label={t("UI_TABLE_VIEW_OBJECT")}>
          <span className="as-cell-json-trigger-glyph">{"{}"}</span>
        </AsJsonPopover>
      </td>
    );
  }
  return <td {...cellProps}>{text}</td>;
}
