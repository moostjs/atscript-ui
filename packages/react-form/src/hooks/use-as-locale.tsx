import { createContext, use, useMemo, useState, type ReactNode } from "react";
import {
  formatLocaleOf,
  getUiTexts,
  NO_LANGUAGES,
  type ClientFactory,
  type UiT,
  type UiTexts,
  type UiTranslate,
} from "@atscript/ui";
import {
  createAppTexts,
  createValueHelpTexts,
  type AsServedTexts,
  type UseValueHelpTextsReturn,
} from "@atscript/ui-core/locale";
import { ref, type Ref } from "@atscript/ui-core/reactivity";
import { useSaysWhenNew } from "./dev-checks";
import { Start, useHandedDown, useHydrating, useTracked } from "./use-tracked";

export { getAsServedTexts, type AsServedTexts } from "@atscript/ui-core/locale";

interface LocaleContextValue {
  texts: UiTexts;
  /** What the server served: a new object with every text that arrives. */
  dicts: Ref<AsServedTexts>;
}

/** Another object for each locale and translator, so that a render has their texts at once. */
const LocaleContext = createContext<LocaleContextValue | null>(null);
const NOTHING_SERVED = ref<AsServedTexts>({});

export interface AsLocaleProviderProps {
  /**
   * The app's locale (BCP 47), for the built-in texts, the model's own texts and the numbers.
   * Left out: the runtime's.
   */
  locale?: string | undefined;
  /**
   * The app's own translator, asked first. Return `undefined` for the built-in text. Another
   * function means other texts, and everything with a text renders again: keep the same one
   * (`useCallback`, or one outside the component) for as long as its texts are the same.
   */
  translate?: UiTranslate | undefined;
  /** In the browser: the texts the server render used (`getAsServedTexts`), so that both show the same. */
  served?: AsServedTexts | undefined;
  /**
   * On a server: any object made for this one render. It collects the texts the server served
   * meanwhile; read them with `getAsServedTexts(ssrContext)` after the render.
   */
  ssrContext?: object | undefined;
  children?: ReactNode;
}

/** The locale and the texts of the app: one, around everything. */
export function AsLocaleProvider(props: AsLocaleProviderProps) {
  const { locale, translate, served, ssrContext, children } = props;
  // The server did not know the country of the user: over its HTML the first render has the same.
  const languages = useHydrating() ? NO_LANGUAGES : undefined;
  const formatLocale = formatLocaleOf(locale, languages);
  const now = useHandedDown({ locale, formatLocale, translate });
  useSaysWhenNew(
    translate,
    "`translate` of <AsLocaleProvider> is another function at every render, so every text is " +
      "read again each time. Wrap it in `useCallback`, or make it outside the component.",
  );
  const [app] = useState(() => createAppTexts({ ...sourceOf(now), served, ssrContext }));
  const [onServer] = useState(ssrContext);
  const context = useMemo(
    (): LocaleContextValue =>
      createAppTexts({ ...sourceOf(now), ssrContext: onServer, sharedWith: app }),
    [now, app, onServer],
  );
  return (
    <LocaleContext value={context}>
      <Start unit={app} />
      {children}
    </LocaleContext>
  );
}

const sourceOf = (
  now: Pick<AsLocaleProviderProps, "locale" | "translate"> & { formatLocale: string | undefined },
) => ({
  locale: () => now.locale,
  formatLocale: () => now.formatLocale,
  translate: ((id, params, at) => now.translate?.(id, params, at)) as UiTranslate,
});

export interface UseAsLocaleReturn {
  /** The app's locale; `undefined` for the runtime's. */
  locale: string | undefined;
  /**
   * A built-in text in the app's language: `t("UI_CANCEL")`, `t("UI_FORM_ADD", { item: "address" })`.
   * The codes and their English texts are `AS_UI_MESSAGES` (`@atscript/ui/messages`).
   */
  t: UiT;
}

/**
 * The app's locale and its texts, for a component: it renders again when one of them changes.
 *
 * ```tsx
 * const { t } = useAsLocale();
 * return <button>{t("UI_CANCEL")}</button>;
 * ```
 */
export function useAsLocale(): UseAsLocaleReturn {
  const provided = use(LocaleContext);
  const texts = provided?.texts ?? getUiTexts();
  const served = useTracked(provided?.dicts ?? NOTHING_SERVED);
  // Another `t` when the texts changed, so that whatever was made with it is made again.
  return useMemo(() => {
    void served;
    return { locale: provided?.texts.locale(), t: (id, params) => texts.t(id, params) };
  }, [provided, texts, served]);
}

/**
 * The texts of the `<AsLocaleProvider>` around the caller, those of this render, if there is one.
 *
 * @internal Shared with `@atscript/react-table`.
 */
export const useProvidedTexts = (): UiTexts | undefined => use(LocaleContext)?.texts;

/**
 * The app's texts for what follows them itself: a unit of the core (`createForm`,
 * `createValueHelp`). A component takes {@link useAsLocale}: it does not render again for a text
 * read here. They follow the locale, and are the same object from render to render, so that no unit
 * is made again for another language.
 */
export function useAsUnitTexts(): UiTexts {
  const [texts] = useState(use(LocaleContext)?.texts);
  return texts ?? getUiTexts();
}

/**
 * The texts of codes bound to a dictionary (`@ui.valueHelp`, a foreign key), for a view that is
 * no form: `useTracked(() => texts.text(field, code))`. `clientFactory`: read when the view is
 * mounted; the app-wide one without it.
 */
export function useValueHelpTexts(clientFactory?: ClientFactory): UseValueHelpTextsReturn {
  const texts = useAsUnitTexts();
  const [help] = useState(() => createValueHelpTexts(texts, clientFactory));
  return help;
}
