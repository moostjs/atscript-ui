/**
 * The locale that numbers and dates are written in, for an app in `locale`: the app chooses the
 * words, the country of the user how a number and a date look. An app in `en` writes
 * `05 Oct 2026` for a browser in `en-GB`, and one in `de` writes `1’234.56` for `de-CH`.
 *
 * - An app that names a country itself (`en-US`) means it for everybody.
 * - `languages`: those of the browser, in the order of the user (default: `navigator.languages`; none
 *   on a server). The first of the same language, and in the same script, that has a country gives it.
 * - `undefined` without a locale, and for one that `Intl` does not know (`de_DE`): the runtime's.
 */
export function formatLocaleOf(
  locale: string | undefined,
  languages: readonly string[] = browserLanguages(),
): string | undefined {
  if (!locale) return undefined;
  if (languages !== known.languages) known = { languages, locales: new Map() };
  const { locales } = known;
  if (!locales.has(locale)) locales.set(locale, find(locale, languages));
  return locales.get(locale);
}

/** The answers for one list: the browser gives the same one until the user changes it. */
let known: { languages: readonly string[]; locales: Map<string, string | undefined> } = {
  languages: [],
  locales: new Map(),
};
/** On a server, and while a page takes over the HTML of one, which did not know the country. */
export const NO_LANGUAGES: readonly string[] = [];

/** Node has a `navigator`, too, with the language of the machine. */
function browserLanguages(): readonly string[] {
  if (typeof window === "undefined" || typeof navigator === "undefined") return NO_LANGUAGES;
  return navigator.languages ?? NO_LANGUAGES;
}

function find(locale: string, languages: readonly string[]): string | undefined {
  const app = localeOf(locale);
  if (!app) return undefined;
  if (app.region) return locale;
  const { language, script } = app.maximize();
  for (const tag of languages) {
    const own = localeOf(tag);
    if (!own?.region) continue;
    // `zh-TW` is written in another script than `zh`, and `zh-Hant` in the same.
    const full = own.maximize();
    if (full.language !== language || full.script !== script) continue;
    // With what else the app says, such as Latin digits: `ar-u-nu-latn`.
    return new Intl.Locale(app, { region: own.region }).toString();
  }
  return locale;
}

function localeOf(tag: string): Intl.Locale | undefined {
  try {
    return new Intl.Locale(tag);
  } catch {
    return undefined;
  }
}
