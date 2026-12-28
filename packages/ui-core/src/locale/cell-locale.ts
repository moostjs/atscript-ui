import type { UiTexts } from "@atscript/ui";
import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "../reactivity";

/** The setting of an app for its cells. What is left out comes from the app's locale, then the browser. */
export interface CellLocale {
  /** A language tag for `Intl`, such as `"en-GB"`. */
  locale?: string;
  /** An IANA time zone, such as `"Europe/Berlin"`; `"system"` is that of the browser. */
  timeZone?: string;
  /** Another name of `locale`, which goes first. */
  language?: string;
  /** Another name of `timeZone`, which goes first. */
  timezone?: string;
}

/** The cell locale as cells read it: resolved, the browser's by default. */
export interface CellLocaleRefs {
  locale: ComputedRef<string>;
  timezone: ComputedRef<string | undefined>;
}

type Source = MaybeRefOrGetter<CellLocale | undefined> | undefined;

/**
 * One pair of computeds for each provided source in an app: every cell under the same provider
 * shares them instead of allocating its own two. By app first: a server renders for many users,
 * and a source may be one object for all of them.
 */
const byApp = new WeakMap<object, WeakMap<object, CellLocaleRefs>>();
const NO_APP = {};
const NO_SOURCE = {};

/**
 * The locale of cells: what `source` says, else the locale of the app (`app`: the texts it
 * provides), else the browser's. The zone: that of `source`, else the browser's.
 */
export function cellLocaleOf(source: Source, app?: Pick<UiTexts, "locale"> | null): CellLocaleRefs {
  const from = app ?? NO_APP;
  const key =
    source && (typeof source === "object" || typeof source === "function") ? source : NO_SOURCE;
  // The browser alone, whose language may be another one for the next table.
  if (from === NO_APP && key === NO_SOURCE) return createCellLocale(undefined, null);
  let bySource = byApp.get(from);
  if (!bySource) byApp.set(from, (bySource = new WeakMap()));
  let refs = bySource.get(key);
  if (!refs) bySource.set(key, (refs = createCellLocale(source, app)));
  return refs;
}

function createCellLocale(
  source: Source,
  app: Pick<UiTexts, "locale"> | null | undefined,
): CellLocaleRefs {
  const locale = computed(() => {
    const own = toValue(source);
    const set = own?.locale?.trim() ? own.locale : own?.language;
    if (set?.trim()) return set;
    const ofApp = app?.locale();
    if (ofApp && isLanguageTag(ofApp)) return ofApp;
    return typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
  });
  const timezone = computed(() => {
    const own = toValue(source);
    const set = own?.timeZone || own?.timezone;
    // Empty / "system" → let Intl pick the browser TZ (passing "system" to
    // DateTimeFormat throws).
    return !set || set === "system" ? undefined : set;
  });
  return { locale, timezone };
}

/** Forms and texts work with a locale such as `de_DE`, which `Intl` refuses; so tables do, too. */
function isLanguageTag(locale: string): boolean {
  try {
    return Intl.getCanonicalLocales(locale).length > 0;
  } catch {
    return false;
  }
}
