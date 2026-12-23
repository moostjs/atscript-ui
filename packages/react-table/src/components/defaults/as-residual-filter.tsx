import { useAsLocale } from "@atscript/react-form/locale";
import { useAsResidualFilter } from "../../hooks";
import type { AsResidualFilterProps } from "../types";

/** A chip for a condition no field can hold, such as one of a link: in words, and to remove. */
export function AsResidualFilter({ expr, index }: AsResidualFilterProps) {
  const { t } = useAsLocale();
  const { text, remove } = useAsResidualFilter(expr, index);
  return (
    <div className="as-residual-filter" title={text}>
      <span className="as-residual-filter-label">{t("UI_FILTER_CUSTOM")}</span>
      <span className="as-residual-filter-text">{text}</span>
      <button
        type="button"
        className="as-residual-filter-remove"
        aria-label={t("UI_FILTER_REMOVE_CUSTOM")}
        onClick={remove}
      >
        <span className="i-as-close" aria-hidden="true" />
      </button>
    </div>
  );
}
