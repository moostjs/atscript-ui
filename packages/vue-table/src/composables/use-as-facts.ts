import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "vue";
import type { TableDef } from "@atscript/ui";
import { markedFacts, recordFacts, type Fact } from "@atscript/ui-table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { useCellLocale } from "./use-cell-locale";
import { useTableContextOptional } from "./use-table-state";

/**
 * Some fields of one record with their names, each written as a table writes it: what `<AsFacts>`
 * shows, for markup of your own. `fields`: default those with `@ui.dict.attr`. Without a `row` the
 * names come alone; without a `type` there are none.
 */
export function useAsFacts(
  type: MaybeRefOrGetter<TableDef["type"] | undefined>,
  row: MaybeRefOrGetter<object | null | undefined>,
  fields?: MaybeRefOrGetter<readonly string[] | undefined>,
): ComputedRef<readonly Fact[]> {
  const ctx = useTableContextOptional();
  const { locale, timezone } = useCellLocale();
  const { t } = useAsTexts();
  return computed(() => {
    const of = toValue(type);
    if (!of) return [];
    const options = ctx?.state.textOptions.value ?? {
      locale: locale.value,
      timeZone: timezone.value,
      t,
    };
    return recordFacts(of, toValue(fields) ?? markedFacts(of), toValue(row), options);
  });
}
