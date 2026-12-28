import {
  activateUiTexts,
  createUiTexts,
  olderCodeOf,
  type UiTexts,
  type UiTranslate,
} from "@atscript/ui";
import { computed, shallowRef, type ComputedRef, type ShallowRef, type Unit } from "../reactivity";

/**
 * The texts the server served during a server render (`/meta` `$i18n`, …), per
 * locale (`""` = no locale): {@link getAsServedTexts} collects them for the browser
 * app, which starts with them. Plain JSON.
 */
export type AsServedTexts = Readonly<Record<string, Readonly<Record<string, string>>>>;

/** Where a server render's app texts are kept on the framework's SSR context. */
const SSR_TEXTS = Symbol.for("atscript.ui.ssr-texts");

export interface AppTextsOptions {
  /** The app's locale (BCP-47), `undefined` for the runtime's. A reactive source works as it is. */
  locale: () => string | undefined;
  /** The locale of its numbers and dates, in place of `formatLocaleOf`: a hydrating page has that of the server at first. */
  formatLocale?: () => string | undefined;
  /** The app's own translator, asked first. */
  translate?: UiTranslate;
  /** The texts the app's server render used ({@link getAsServedTexts}): a hydrating app starts with them. */
  served?: AsServedTexts | null;
  /** On a server: the render's context object, which keeps this request's texts for {@link getAsServedTexts}. */
  ssrContext?: object | null;
  /** Other texts of the same app, with a locale of their own: these share what the server served. */
  sharedWith?: Pick<AppTexts, "dicts">;
}

/**
 * An app's UI texts. `start()` makes them the ones code outside components reads
 * (`getUiTexts`): start them in a browser only, a server renders for many users.
 */
export interface AppTexts extends Unit {
  texts: UiTexts;
  /** A new object when a text may read differently: another locale, or texts the server served. */
  revision: ComputedRef<object>;
  /** What the server served, per locale. */
  dicts: ShallowRef<AsServedTexts>;
}

/** The UI texts of one app: what `provideAsLocale` provides. */
export function createAppTexts(opts: AppTextsOptions): AppTexts {
  const { locale, formatLocale, translate, served } = opts;
  const ownTranslate = translate && (() => translate);
  // A server render keeps this request's texts on its SSR context, for
  // `getAsServedTexts` — never in module state.
  const ssr = opts.ssrContext as Record<symbol, SsrTexts | undefined> | null | undefined;
  const render = ssr
    ? (ssr[SSR_TEXTS] ??= { dicts: shallowRef<AsServedTexts>({}), unserved: new Map() })
    : null;
  // The providers of one server render share its served texts, as the
  // hydrating browser's providers all start with the same snapshot.
  const dicts = render?.dicts ?? opts.sharedWith?.dicts ?? shallowRef<AsServedTexts>({});
  let texts = createUiTexts({ locale, formatLocale, translate: ownTranslate, dicts });
  if (served) {
    for (const [loc, dict] of Object.entries(served)) texts.merge(loc || undefined, dict);
  }
  if (render) texts = pinUnserved(texts, render, ownTranslate);
  const revision = computed(() => ({ locale: locale(), dicts: dicts.value }));
  return { texts, revision, dicts, start: () => activateUiTexts(texts) };
}

/** A server render's served texts (shared by its providers), and the ids it read before they were served. */
interface SsrTexts {
  dicts: ShallowRef<AsServedTexts>;
  /** Per locale (`""` = none): ids some provider looked up before a text was served for them. */
  unserved: Map<string, Set<string>>;
}

/**
 * `texts` for one server render, so the HTML and the hydrating browser agree
 * everywhere: an id looked up before the server served a text for it shows
 * the fallback (`translate`, else English) for the rest of the render — in
 * every provider of the render — and is left out of `getAsServedTexts`.
 */
function pinUnserved(
  texts: UiTexts,
  render: SsrTexts,
  translate: (() => UiTranslate | undefined) | undefined,
): UiTexts {
  // The same texts without any served dict: the fallback a pinned id shows.
  const fallback = createUiTexts({ ...texts, translate });
  return {
    ...texts,
    t: (id, params, numberLocale) => {
      const key = texts.locale() ?? "";
      let pinned = render.unserved.get(key);
      if (pinned?.has(id)) return fallback.t(id, params, numberLocale);
      const dict = render.dicts.value[key];
      const older = olderCodeOf(id);
      const isServed = (code: string) => !!dict && Object.hasOwn(dict, code);
      if (!isServed(id) && !(older && isServed(older))) {
        if (!pinned) render.unserved.set(key, (pinned = new Set()));
        pinned.add(id);
        // The browser would take its text for this one.
        if (older) pinned.add(older);
      }
      return texts.t(id, params, numberLocale);
    },
  };
}

/**
 * Server side: the texts the server served while rendering this app (merged
 * into its UI texts, e.g. `/meta` `$i18n`) — pass the context object of the
 * render, after it is done. `undefined` when nothing was served (or the app has
 * no locale of its own). Put it into the state your server transfers to the
 * browser and start the app's texts with it there, so the browser renders the
 * same texts before its own requests come back.
 *
 * A text the render looked up before the server served it shows the fallback
 * everywhere in that render and is left out: the hydrating browser shows the
 * fallback too, and its own request switches it afterwards.
 */
export function getAsServedTexts(ssrContext: object): AsServedTexts | undefined {
  const render = (ssrContext as Record<symbol, SsrTexts | undefined>)[SSR_TEXTS];
  if (!render) return undefined;
  let out: Record<string, Record<string, string>> | undefined;
  for (const [locale, dict] of Object.entries(render.dicts.value)) {
    const skip = render.unserved.get(locale);
    for (const [id, text] of Object.entries(dict)) {
      if (skip?.has(id)) continue;
      ((out ??= {})[locale] ??= {})[id] = text;
    }
  }
  return out;
}
