import { computed, toValue, type ComputedRef, type MaybeRefOrGetter } from "../reactivity";

// Decoupled from the app preferences so cells stay framework-agnostic at the prefs
// source — the app root decides where the values come from and pipes them in.
export interface CellLocale {
  language?: string;
  timezone?: string;
}

/** The cell locale as cells read it: resolved, the browser's by default. */
export interface CellLocaleRefs {
  locale: ComputedRef<string>;
  timezone: ComputedRef<string | undefined>;
}

/**
 * One pair of computeds per provided source: every cell under the same
 * provider shares them instead of allocating its own two per cell.
 */
const bySource = new WeakMap<object, CellLocaleRefs>();

/** The cell locale of a provided source; without one, the browser's language and zone. */
export function cellLocaleOf(
  source: MaybeRefOrGetter<CellLocale | undefined> | undefined,
): CellLocaleRefs {
  if (source === null || (typeof source !== "object" && typeof source !== "function")) {
    return createCellLocale(source);
  }
  let refs = bySource.get(source);
  if (!refs) bySource.set(source, (refs = createCellLocale(source)));
  return refs;
}

function createCellLocale(
  source: MaybeRefOrGetter<CellLocale | undefined> | undefined,
): CellLocaleRefs {
  const locale = computed(() => {
    const lang = source ? toValue(source)?.language : undefined;
    if (lang && lang.trim().length > 0) return lang;
    return typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-US";
  });
  const timezone = computed(() => {
    const tz = source ? toValue(source)?.timezone : undefined;
    // Empty / "system" → let Intl pick the browser TZ (passing "system" to
    // DateTimeFormat throws).
    if (!tz || tz === "system") return undefined;
    return tz;
  });
  return { locale, timezone };
}
