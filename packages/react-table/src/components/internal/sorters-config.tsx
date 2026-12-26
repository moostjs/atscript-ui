import type { ColumnDef } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { useAsSorterList } from "../../hooks";
import type { AsSortersConfigProps } from "../types";
import { OrderableList } from "./orderable-list";

const valueOf = (column: ColumnDef) => column.path;
const labelOf = (column: ColumnDef) => column.label;

/** The sorters to choose and to order, with their directions. */
export function SortersConfig({ columns, ...options }: AsSortersConfigProps) {
  const { t } = useAsLocale();
  const { sorters, setFields, setDirection } = useAsSorterList(options);
  const sorterOf = (field: string) => sorters.find((sorter) => sorter.field === field);
  return (
    <OrderableList
      label={t("UI_TABLE_SORTERS")}
      items={columns}
      getValue={valueOf}
      getLabel={labelOf}
      value={sorters.map((sorter) => sorter.field)}
      onChange={setFields}
      disabled={sorters.filter((sorter) => sorter.forced).map((sorter) => sorter.field)}
      renderLabel={({ label, value }) => {
        const sorter = sorterOf(value);
        const directions = [
          { direction: "asc", text: t("UI_TABLE_ASC"), title: t("UI_TABLE_ASCENDING") },
          { direction: "desc", text: t("UI_TABLE_DESC"), title: t("UI_TABLE_DESCENDING") },
        ] as const;
        return (
          <div className="as-sorter-label">
            {sorter && (
              <span
                className="as-sorter-index"
                title={t("UI_TABLE_SORT_PRIORITY", { n: sorter.priority })}
              >
                {sorter.priority}
              </span>
            )}
            <span className="as-orderable-list-item-label" title={label}>
              {label}
            </span>
            {sorter && (
              <span
                className={cx("as-sorter-segment", sorter.forced && "as-sorter-direction-disabled")}
                role="group"
                aria-label={t("UI_TABLE_SORT_DIRECTION")}
              >
                {directions.map(({ direction, text, title }) => (
                  <button
                    key={direction}
                    type="button"
                    className={cx(
                      "as-sorter-segment-btn",
                      sorter.direction === direction && "as-sorter-segment-btn-active",
                    )}
                    disabled={sorter.forced}
                    title={title}
                    onClick={(event) => {
                      event.stopPropagation();
                      setDirection(value, direction);
                    }}
                  >
                    {text}
                  </button>
                ))}
              </span>
            )}
          </div>
        );
      }}
      renderExtra={(value) =>
        sorterOf(value)?.forced && (
          <span className="as-sorter-lock">
            <span aria-hidden="true">{"\u{1F512}"}</span> {t("UI_TABLE_LOCKED")}
          </span>
        )
      }
    />
  );
}
