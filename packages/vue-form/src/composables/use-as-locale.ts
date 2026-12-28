import {
  formatLocaleOf,
  getUiTexts,
  NO_LANGUAGES,
  type UiT,
  type UiTexts,
  type UiTranslate,
} from "@atscript/ui";
import { createAppTexts, createUiLocaleKey, type AsServedTexts } from "@atscript/ui-core/locale";
import {
  type App,
  type ComputedRef,
  type InjectionKey,
  type ShallowRef,
  computed,
  getCurrentInstance,
  getCurrentScope,
  hasInjectionContext,
  inject,
  onMounted,
  onScopeDispose,
  provide,
  shallowRef,
  ssrContextKey,
} from "vue";

export { getAsServedTexts, type AsServedTexts } from "@atscript/ui-core/locale";

/**
 * The app's locale and UI texts: the BCP-47 locale for `Intl` formatting
 * (decimal separator, thousands, currency symbol, dates) in forms and tables,
 * and the language of the built-in texts (buttons, labels, messages) of every
 * `@atscript/vue-*` component. `provideCellLocale` in `@atscript/vue-table`
 * names another locale for the cells of tables, and their time zone.
 *
 * One per app, never module-global: a server rendering for many users keeps
 * each app's locale. Interned (`Symbol.for`): one key across module copies.
 */
const AS_LOCALE_KEY: InjectionKey<UiTexts> = Symbol.for("atscript.ui.locale");

/** The server-rendered texts the browser app starts with (`provideAsServedTexts`). */
const AS_SERVED_TEXTS_KEY: InjectionKey<AsServedTexts> = Symbol.for("atscript.ui.served-texts");

/**
 * Provides the app's locale. `getter` returns a BCP-47 locale (or
 * `undefined` for the runtime's); reactive sources work as they are
 * (`() => prefs.value.language`). The built-in texts follow it: the texts the
 * server served for the locale, else English — or your own `translate`
 * first (return `undefined` to fall back).
 *
 * Call it once at the app root. To switch the language of an open page,
 * remount the view (`<RouterView :key="locale" />`): the built-in component
 * texts, tables and value help follow a new locale at the next mount (a form's own
 * model texts re-render without a remount). With server rendering,
 * hand the texts the render used to the browser app: {@link getAsServedTexts}
 * and {@link provideAsServedTexts}.
 */
export function provideAsLocale(getter: () => string | undefined, translate?: UiTranslate): void {
  // The server did not know the country of the user: over its HTML the first render has the same.
  const isHydrating = shallowRef(!!getCurrentInstance()?.vnode.el);
  if (isHydrating.value) onMounted(() => (isHydrating.value = false));
  const appTexts = createAppTexts({
    locale: getter,
    formatLocale: () => formatLocaleOf(getter(), isHydrating.value ? NO_LANGUAGES : undefined),
    translate,
    served: inject(AS_SERVED_TEXTS_KEY, null),
    ssrContext: typeof window === "undefined" ? inject(ssrContextKey, null) : null,
  });
  provide(AS_LOCALE_KEY, appTexts.texts);
  // Code outside components (definitions built from metadata, table state)
  // reads the browser app's texts; on a server it never sees an app's.
  if (typeof window !== "undefined") onScopeDispose(appTexts.start());
}

/**
 * Browser side: the texts the server render used ({@link getAsServedTexts}),
 * merged into the app's texts when `provideAsLocale` creates them — call it
 * before `app.mount()`. Nothing to merge (`undefined`) is fine.
 *
 * @example
 * ```ts
 * const { app } = createApp();
 * provideAsServedTexts(app, window.__SSR_STATE__?.asTexts);
 * app.mount("#app");
 * ```
 */
export function provideAsServedTexts(app: App, served: AsServedTexts | undefined): void {
  if (served) app.provide(AS_SERVED_TEXTS_KEY, served);
}

export interface UseAsLocaleReturn {
  /** Resolved locale; `undefined` when no provider is present (runtime locale). */
  locale: ComputedRef<string | undefined>;
  /**
   * A built-in UI text in the app's locale — `t("UI_CANCEL")`,
   * `t("UI_FORM_ADD", { item: "address" })`. The codes and their English
   * texts are `AS_UI_MESSAGES` (`@atscript/ui/messages`).
   */
  t: UiT;
}

/**
 * The app's UI texts when a `provideAsLocale` is above the caller, else `null`.
 *
 * @internal Shared with `@atscript/vue-table`.
 */
export function injectAsTexts(): UiTexts | null {
  return hasInjectionContext() ? inject(AS_LOCALE_KEY, null) : null;
}

/**
 * The app's UI texts (`provideAsLocale`), else the global ones
 * (`setUiLocale`). One `inject` — cheap enough for per-row components.
 *
 * @internal Shared with `@atscript/vue-table` and `@atscript/vue-wf`.
 */
export function useAsTexts(): UiTexts {
  return injectAsTexts() ?? getUiTexts();
}

export function useAsLocale(): UseAsLocaleReturn {
  const provided = injectAsTexts();
  const texts = provided ?? getUiTexts();
  return { locale: computed(() => provided?.locale()), t: texts.t };
}

/** The locale `explicit` returns, else that of the app's numbers: what the number composables format with. */
export function useLocaleOr(explicit?: () => string | undefined): () => string | undefined {
  const provided = injectAsTexts();
  return () => explicit?.() || provided?.formatLocale();
}

/**
 * The app's current UI locale as a ref: follows a `provideAsLocale` getter
 * and `setUiLocale` (which is not reactive) — for a `:key` that rebuilds a
 * view, or a watch that re-binds one, when the locale changes.
 *
 * @internal Shared with `@atscript/vue-table`.
 */
export function useUiLocaleKey(texts: Pick<UiTexts, "locale">): ShallowRef<string | undefined> {
  const localeKey = createUiLocaleKey(texts);
  const stop = localeKey.start();
  if (getCurrentScope()) onScopeDispose(stop);
  return localeKey.key;
}
