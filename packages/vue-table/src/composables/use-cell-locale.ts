import { cellLocaleOf, type CellLocale, type CellLocaleRefs } from "@atscript/ui-core/locale";
import { injectAsTexts } from "@atscript/vue-form/locale";
import { inject, provide, type MaybeRefOrGetter } from "vue";

export type { CellLocale } from "@atscript/ui-core/locale";

const CELL_LOCALE_KEY = "__as_cell_locale";

/**
 * The language and the time zone of the cells below, where they are others than those of the app
 * (`provideAsLocale`) and of the browser.
 */
export function provideCellLocale(source: MaybeRefOrGetter<CellLocale | undefined>): void {
  provide(CELL_LOCALE_KEY, source);
}

export function useCellLocale(): CellLocaleRefs {
  const source = inject<MaybeRefOrGetter<CellLocale | undefined>>(CELL_LOCALE_KEY, undefined);
  return cellLocaleOf(source, injectAsTexts());
}
