import { cellLocaleOf, type CellLocale, type CellLocaleRefs } from "@atscript/ui-core/locale";
import { inject, provide, type MaybeRefOrGetter } from "vue";

export type { CellLocale } from "@atscript/ui-core/locale";

const CELL_LOCALE_KEY = "__as_cell_locale";

export function provideCellLocale(source: MaybeRefOrGetter<CellLocale | undefined>): void {
  provide(CELL_LOCALE_KEY, source);
}

export function useCellLocale(): CellLocaleRefs {
  return cellLocaleOf(inject<MaybeRefOrGetter<CellLocale | undefined>>(CELL_LOCALE_KEY, undefined));
}
