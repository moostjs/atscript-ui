import { use, useCallback } from "react";
import type { TableDef } from "@atscript/ui";
import { markedFacts, recordFacts, type Fact } from "@atscript/ui-table";
import { useSame } from "@atscript/react-form/internal";
import { useAsUnitTexts, useTracked } from "@atscript/react-form/reactivity";
import { TableContext } from "./context";
import { coreOf } from "./table-handle";
import { useCellLocaleRefs } from "./use-cell-locale";

const NONE: readonly Fact[] = [];

/**
 * Some fields of one record with their names, each written as a table writes it: what `<AsFacts>`
 * shows, for markup of your own. `fields`: default those with `@ui.dict.attr`. Without a `row` the
 * names come alone; without a `type` there are none.
 */
export function useAsFacts(
  type: TableDef["type"] | undefined,
  row: object | null | undefined,
  fields?: readonly string[],
): readonly Fact[] {
  const context = use(TableContext);
  const state = context && coreOf(context.table).state;
  const { locale, timezone } = useCellLocaleRefs();
  const { t } = useAsUnitTexts();
  const paths = useSame(fields);
  const read = useCallback(() => {
    if (!type) return NONE;
    const options = state
      ? state.textOptions.value
      : { locale: locale.value, timeZone: timezone.value, t };
    return recordFacts(type, paths ?? markedFacts(type), row, options);
  }, [type, row, paths, state, locale, timezone, t]);
  return useTracked(read);
}
