import { getNumberFormat } from "../form/decimal-format";
import { AS_UI_MESSAGES } from "../messages";
import { formatLocaleOf } from "./format-locale";

/** Message params: the values a text's `{name}` placeholders are filled with. */
export type UiTextParams = Record<string, unknown>;

/**
 * An app's own translator for the built-in UI texts: return the final text
 * (params already filled in), or `undefined` to fall back to the texts the
 * server served for the locale, then to English. `id` is a code of
 * `AS_UI_MESSAGES` (`UI_CANCEL`, …) or a literal text — also the
 * texts of the model a form renders from a type compiled into the client
 * (labels, descriptions, hints, placeholders, prefixes, option labels, titles,
 * nav labels, …): the source text is the id, as in the catalogue the server
 * translates served schemas with.
 */
export type UiTranslate = (
  id: string,
  params: UiTextParams | undefined,
  locale: string | undefined,
) => string | undefined;

/** `t(id, params?)` — a UI text in the current locale. */
export type UiT = (id: string, params?: UiTextParams) => string;

/** Served texts per locale: `{ [locale]: { [code or text]: template } }` (`""` = no locale). */
type UiDicts = Readonly<Record<string, Readonly<Record<string, string>>>>;

/**
 * One source of UI texts: the browser-global one (`setUiLocale`) or that
 * of an app, which the form packages provide.
 *
 * @internal Shared with the framework packages.
 */
export interface UiTexts {
  /** The current locale: that of the words. */
  locale: () => string | undefined;
  /** The locale numbers and dates are written in for it ({@link formatLocaleOf}). */
  formatLocale: () => string | undefined;
  /**
   * A text in the current locale — reactive when the locale and the dict
   * are: your translator's text, else the text the server served for the
   * locale, else English (`AS_UI_MESSAGES`), else `id` — with `{name}`
   * placeholders filled. `numberLocale`: writes the counts in it as another locale does, that of
   * the cells of a table (default: {@link formatLocale}).
   */
  t: (id: string, params?: UiTextParams, numberLocale?: string) => string;
  /**
   * Merges texts the server served for `locale` (an `$i18n` dict: codes and
   * literal texts) into that locale's dict. Pass the locale the request was
   * made for: a late answer for a previous locale lands in that locale's dict,
   * never in the current one.
   */
  merge: (locale: string | undefined, served: unknown) => void;
}

/**
 * The code whose text stands in for `id` where the app has none of its own for it: for one row
 * (`…_ONE`) that for many, which the app may have translated alone; for a missing answer the one that
 * workflows had for it first.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function olderCodeOf(id: string): string | undefined {
  if (id === "UI_OFFLINE_NOT_SENT") return "UI_WF_NETWORK_ERROR";
  if (!id.endsWith("_ONE") || !Object.hasOwn(AS_UI_MESSAGES, id)) return undefined;
  const base = id.slice(0, -"_ONE".length);
  const many = `${base}_MANY`;
  return Object.hasOwn(AS_UI_MESSAGES, many) ? many : base;
}

const PLACEHOLDER = /\{(\w+)\}/g;

/**
 * The placeholders of our texts that say how many. Callers give them the number itself, for the
 * word forms of an app's translator, and `fill` writes it with the separators of the locale. A
 * number in any other placeholder stays plain: a year, an id, a value of a filter, a place in a
 * list. `ui-texts.spec.ts` wants every placeholder of `AS_UI_MESSAGES` in one of the two lists.
 */
export const COUNTS: ReadonlySet<string> = new Set(["count", "total", "shown", "max", "limit"]);

/**
 * Fills `{name}` placeholders in one pass (arrays joined with `, `); a
 * placeholder without a param stays, filled-in values are never filled again.
 * `hasCounts`: a text of `AS_UI_MESSAGES`, whose counts are written as `locale` does.
 */
function fill(
  template: string,
  params: UiTextParams | undefined,
  hasCounts: boolean,
  locale: string | undefined,
): string {
  if (!params || !template.includes("{")) return template;
  return template.replace(PLACEHOLDER, (match, name: string) => {
    const value = Object.hasOwn(params, name) ? params[name] : undefined;
    if (value === undefined) return match;
    if (hasCounts && typeof value === "number" && COUNTS.has(name)) {
      return getNumberFormat(locale, {}).format(value);
    }
    return Array.isArray(value)
      ? value.map(String).join(", ")
      : String(value as string | number | boolean | bigint | null);
  });
}

const isOurs = (id: string): id is keyof typeof AS_UI_MESSAGES => Object.hasOwn(AS_UI_MESSAGES, id);

let failureLogged = false;

/** The translator's text; `undefined` when it has none or throws (logged once). */
function callTranslator(
  translate: UiTranslate,
  id: string,
  params: UiTextParams | undefined,
  locale: string | undefined,
): string | undefined {
  try {
    const out = translate(id, params, locale);
    return typeof out === "string" ? out : undefined;
  } catch (error) {
    if (!failureLogged) {
      failureLogged = true;
      console.error(`[atscript-ui] The UI translator threw for "${id}" (logged once)`, error);
    }
    return undefined;
  }
}

/** The string entries of a served `$i18n` dict, `undefined` when it has none. */
function servedEntries(served: unknown): Record<string, string> | undefined {
  if (typeof served !== "object" || served === null || Array.isArray(served)) return undefined;
  let out: Record<string, string> | undefined;
  for (const [id, text] of Object.entries(served)) {
    if (typeof text === "string") (out ??= {})[id] = text;
  }
  return out;
}

/**
 * Creates a source of UI texts. `dicts` holds the served texts — pass a Vue
 * `shallowRef({})` for reactive lookups; it is replaced wholesale on merge.
 *
 * @internal Shared with the `@atscript/vue-*` packages.
 */
export function createUiTexts(opts: {
  locale: () => string | undefined;
  /** Default: {@link formatLocaleOf} the locale. */
  formatLocale?: () => string | undefined;
  translate?: () => UiTranslate | undefined;
  dicts?: { value: UiDicts };
}): UiTexts {
  const { locale, translate, formatLocale = () => formatLocaleOf(locale()) } = opts;
  const dicts = opts.dicts ?? { value: {} };
  /** The translator's text for `id`, else the served one. */
  const ownText = (
    id: string,
    params: UiTextParams | undefined,
    numberLocale: string | undefined,
  ): string | undefined => {
    const loc = locale();
    const translator = translate?.();
    if (translator) {
      const own = callTranslator(translator, id, params, loc);
      // i18n libraries answer a missing key with the key itself: untranslated.
      if (own !== undefined && own !== id) return own;
    }
    const dict = dicts.value[loc ?? ""];
    return dict && Object.hasOwn(dict, id)
      ? fill(dict[id]!, params, isOurs(id), numberLocale ?? formatLocale())
      : undefined;
  };
  const t: UiTexts["t"] = (id, params, numberLocale) => {
    const older = olderCodeOf(id);
    const own =
      ownText(id, params, numberLocale) ?? (older && ownText(older, params, numberLocale));
    if (own !== undefined) return own;
    return isOurs(id)
      ? fill(AS_UI_MESSAGES[id], params, true, numberLocale ?? formatLocale())
      : fill(id, params, false, undefined);
  };
  const merge = (loc: string | undefined, served: unknown) => {
    const entries = servedEntries(served);
    if (!entries) return;
    const key = loc ?? "";
    const prev = dicts.value[key];
    if (prev && Object.keys(entries).every((id) => prev[id] === entries[id])) return;
    dicts.value = { ...dicts.value, [key]: Object.freeze({ ...prev, ...entries }) };
  };
  return { locale, formatLocale, t, merge };
}

// ── The browser-global source ────────────────────────────────

let globalLocale: string | undefined;
let globalTranslate: UiTranslate | undefined;
const globalSource = createUiTexts({
  locale: () => globalLocale,
  translate: () => globalTranslate,
});
const globalTexts: UiTexts = {
  ...globalSource,
  // One process renders for many users on a server: the texts one request's
  // server served (its `$i18n`) must never reach the next request through the
  // process-global source. Only an app's own texts (`provideAsLocale`) take
  // them there; in a browser the global source belongs to the one user.
  merge: (locale, served) => {
    if (typeof window !== "undefined") globalSource.merge(locale, served);
  },
};
/** Activated sources, most recent last; the global one when empty. */
const activated: UiTexts[] = [];

/**
 * Sets the locale of the built-in UI texts, and optionally your own
 * translator for them, for an app that does not use the Vue provider
 * (`provideAsLocale` in `@atscript/vue-form`). Browser-global: never call it
 * on a server that renders for many users.
 *
 * @example
 * ```ts
 * setUiLocale("de", (id, params) => i18n.t(id, params));
 * ```
 */
export function setUiLocale(locale: string | undefined, translate?: UiTranslate): void {
  const changed = locale !== globalLocale;
  globalLocale = locale;
  globalTranslate = translate;
  if (changed) for (const listener of localeListeners) listener();
}

const localeListeners = new Set<() => void>();

/**
 * Runs `listener` whenever `setUiLocale` changes the browser-global locale
 * (it is not reactive); returns the unsubscribe. For views that follow a
 * locale switch without a remount.
 *
 * @internal Shared with the `@atscript/vue-*` packages.
 */
export function onUiLocaleChange(listener: () => void): () => void {
  localeListeners.add(listener);
  return () => {
    localeListeners.delete(listener);
  };
}

/**
 * The texts code outside a component reads (definitions built from
 * metadata, table state): the browser-side app provider's when one is
 * active, else the browser-global ones (`setUiLocale`).
 *
 * @internal Shared with the `@atscript/vue-*` packages.
 */
export function getUiTexts(): UiTexts {
  return activated.at(-1) ?? globalTexts;
}

/**
 * Makes `texts` the ones {@link getUiTexts} returns (browser only — the Vue
 * provider never calls it on a server) until undone; undoing one of several
 * gives the most recent remaining one back. Returns the undo (idempotent).
 *
 * @internal Shared with `@atscript/vue-form`.
 */
export function activateUiTexts(texts: UiTexts): () => void {
  activated.push(texts);
  let undone = false;
  return () => {
    if (undone) return;
    undone = true;
    activated.splice(activated.lastIndexOf(texts), 1);
  };
}
