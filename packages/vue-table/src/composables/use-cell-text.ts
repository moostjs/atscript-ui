import { createCellTexts, type CellTexts } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useCellLocale } from "./use-cell-locale";
import { useTableContextOptional } from "./use-table-state";

/**
 * The texts of cells, as the stock cells show them (since 0.1.207): inside a
 * table its `state.cellText` / `state.cellItems` — option labels, a code with
 * its text, numbers and dates in the cell locale and the table's zone; outside
 * one (a bare `<AsTableBase>`) the same rule in the cell locale and its zone,
 * without dictionary texts. For a custom cell. Call in `setup`.
 */
export function useCellText(): CellTexts {
  const ctx = useTableContextOptional();
  if (ctx) return { cellText: ctx.state.cellText, cellItems: ctx.state.cellItems };
  const { locale, timezone } = useCellLocale();
  const { t } = useAsTexts();
  return createCellTexts(() => ({ locale: locale.value, timeZone: timezone.value, t }));
}
