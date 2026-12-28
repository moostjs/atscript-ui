/**
 * Framework-agnostic decimal formatting + parsing helpers shared by
 * `@atscript/vue-table` (read-only cell display) and `@atscript/vue-form`
 * (editable amount/measure inputs). Symmetric output is the contract —
 * a value rendered in a cell must read identically when displayed in
 * the form composables, modulo currency / unit adornment.
 *
 * The functions here are intentionally pure (no `Number()` round-trips
 * in the storage value path) — decimal-as-string correctness depends on
 * not bouncing through floats.
 */

export interface CurrencyDisplay {
  /** Narrow symbol: "$" / "€" / "US$" depending on locale. Falls back to code on Intl failure. */
  symbol: string;
  /** Whether the symbol typically sits left or right of the amount. */
  position: "prefix" | "suffix";
}

export interface DecimalParts {
  sign: "" | "-";
  /** Integer part, no thousands separator, no leading zeros beyond "0". */
  integer: string;
  /** Decimal part as captured, no separator. Empty string if absent. */
  decimal: string;
}

export interface FormatDecimalOptions {
  value: string | number | null | undefined;
  /** Fraction digits shown: padded with zeros, cut past it — money aside (`formatDecimalForDisplay`). */
  scale?: number;
  locale?: string;
  /** When set → Intl.NumberFormat with style:currency (`formatDecimalForDisplay`). */
  currency?: string;
  /** When set (and no currency) → "<formatted> <unit>". */
  unit?: string;
  /** Without a `currency`: the one whose separators to write, not its sign, as an input beside it does. */
  separatorsOf?: string;
  /**
   * Whether to group thousands. Grouping is reserved for measured values, so
   * the default is derived: true when `currency`, `unit`, or `scale` is set,
   * false for plain numbers. Pass explicitly to override.
   */
  useGrouping?: boolean;
}

// Whitespace characters Intl might emit as a grouping separator across
// locales. NBSP (U+00A0), narrow NBSP (U+202F), regular space (U+0020).
const WHITESPACE_GROUP_RE = /[   ]/g;

// ── Intl.NumberFormat construction cache ──────────────────────
//
// Intl formatter constructors cost 0.5–2ms cold / ~50μs cached; called once
// per cell per render on virtual-scroll tables AND once per reactive read on
// every form composable, the construction quickly dominates render time.
// Keys collapse to a stable string so identical option sets share one
// formatter. Bounded by the number of distinct (locale, options) pairs in
// the app — in practice O(currencies × locales), well under any sane cap.
const numberFormatCache = new Map<string, Intl.NumberFormat>();

/**
 * A cached `Intl.NumberFormat`.
 *
 * @internal Shared with `@atscript/ui-table`.
 */
export function getNumberFormat(
  locale: string | undefined,
  opts: Intl.NumberFormatOptions,
): Intl.NumberFormat {
  const key = `${locale ?? ""}|${opts.style ?? ""}|${opts.currency ?? ""}|${opts.currencyDisplay ?? ""}|${opts.useGrouping ?? ""}|${opts.minimumFractionDigits ?? ""}|${opts.maximumFractionDigits ?? ""}|${opts.notation ?? ""}|${opts.maximumSignificantDigits ?? ""}|${opts.signDisplay ?? ""}`;
  let f = numberFormatCache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, opts);
    numberFormatCache.set(key, f);
  }
  return f;
}

// ── Locale-derived separators ─────────────────────────────────

const currencyDisplayCache = new Map<string, CurrencyDisplay>();
const currencyDecimalsCache = new Map<string, number | undefined>();

interface Separators {
  decimal: string;
  group: string;
}

const separatorCache = new Map<string, Separators>();

/**
 * What stands between the digits in `locale`: of an amount in `currency`, else of any other number.
 * They differ in some countries: Austria writes `1 234,5 kg` and `€ 1.234,50`.
 */
function separatorsOf(locale: string | undefined, currency: string | undefined): Separators {
  const key = `${locale ?? ""}|${currency ?? ""}`;
  let out = separatorCache.get(key);
  if (!out) {
    out = { decimal: ".", group: "" };
    try {
      const parts = getNumberFormat(locale, {
        ...(currency && { style: "currency", currency }),
        useGrouping: true,
        minimumFractionDigits: 1,
        maximumFractionDigits: 1,
      }).formatToParts(1000000.1);
      const of = (type: string) => parts.find((part) => part.type === type)?.value;
      out = { decimal: of("decimal") ?? ".", group: of("group") ?? "" };
    } catch {
      // Intl does not know the currency, or the locale.
      if (currency) out = separatorsOf(locale, undefined);
    }
    separatorCache.set(key, out);
  }
  return out;
}

/** "." in en-US, "," in fr-FR. Without a locale, that of the runtime. `currency`: in an amount. */
export function getDecimalSeparator(locale?: string, currency?: string): string {
  return separatorsOf(locale, currency).decimal;
}

/**
 * "," in en-US, NNBSP (U+202F) in fr-FR. Returns "" when no grouping is
 * applied (or when Intl rejects the locale). `currency`: in an amount.
 */
export function getThousandsSeparator(locale?: string, currency?: string): string {
  return separatorsOf(locale, currency).group;
}

/** What else may stand between the digits of a pasted number: as in another number, or an amount. */
function otherSeparatorsOf(locale: string | undefined, own: Separators): Separators[] {
  // Any currency: nearly all have the same.
  const others = [separatorsOf(locale, undefined), separatorsOf(locale, "EUR")];
  return others.filter(({ decimal, group }) => decimal !== own.decimal || group !== own.group);
}

/**
 * All signs that group digits in what a user types: the locale's own, and that of its amounts in
 * another number (or the other way round), unless it is the decimal sign here. So `1.234` is one
 * thousand and more in every field of an Austrian.
 *
 * @internal Shared with `@atscript/ui-core`.
 */
export function groupSignsOf(locale?: string, currency?: string): string {
  const own = separatorsOf(locale, currency);
  const others = otherSeparatorsOf(locale, own).map(({ group }) => group);
  return [...new Set([own.group, ...others])].filter((sign) => sign !== own.decimal).join("");
}

const secondaryGroupCache = new Map<string, number>();

/** Digits of each group but the last (always 3): 2 in Indian locales (`12,34,567`), else 3. */
function secondaryGroupSize(locale?: string): number {
  const key = locale ?? "";
  let size = secondaryGroupCache.get(key);
  if (size === undefined) {
    size = 3;
    try {
      const groups = getNumberFormat(locale, { useGrouping: true })
        .formatToParts(1e9)
        .filter((p) => p.type === "integer");
      // Code points: some scripts' digits are surrogate pairs.
      if (groups.length > 2) size = [...groups.at(-2)!.value].length;
    } catch {
      /* fall through with 3 */
    }
    secondaryGroupCache.set(key, size);
  }
  return size;
}

// ── Currency metadata ─────────────────────────────────────────

export function getCurrencyDisplayParts(code: string, locale?: string): CurrencyDisplay {
  const key = `${locale ?? ""}|${code}`;
  const cached = currencyDisplayCache.get(key);
  if (cached) return cached;
  let out: CurrencyDisplay = { symbol: code, position: "prefix" };
  try {
    const parts = getNumberFormat(locale, {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
    }).formatToParts(0);
    const idxCur = parts.findIndex((p) => p.type === "currency");
    const idxInt = parts.findIndex((p) => p.type === "integer");
    out = {
      symbol: parts[idxCur]?.value ?? code,
      position: idxInt === -1 || idxCur < idxInt ? "prefix" : "suffix",
    };
  } catch {
    /* fall through with code-as-symbol default */
  }
  currencyDisplayCache.set(key, out);
  return out;
}

/**
 * Currency's natural decimal count via Intl. JPY=0, USD/EUR=2, BHD/KWD=3.
 * Returns `undefined` for codes Intl doesn't know — caller falls back to
 * `dbPrecisionScale`.
 */
export function getCurrencyDecimals(code: string, locale?: string): number | undefined {
  if (!code) return undefined;
  const key = `${locale ?? ""}|${code}`;
  if (currencyDecimalsCache.has(key)) return currencyDecimalsCache.get(key);
  let out: number | undefined;
  try {
    const opts = getNumberFormat(locale, { style: "currency", currency: code }).resolvedOptions();
    const max = opts.maximumFractionDigits;
    out = typeof max === "number" ? max : undefined;
  } catch {
    out = undefined;
  }
  currencyDecimalsCache.set(key, out);
  return out;
}

// ── Decimal string operations (string-only, no Number()) ──────

/** Bidi marks `Intl` puts around a minus sign in right-to-left locales. */
const BIDI_MARK_RE = /[\u200e\u200f\u061c]/g;
const isApostrophe = (sign: string) => sign === "'" || sign === "\u2019";
const NON_ASCII_DIGIT_RE = /(?![0-9])\p{Nd}/gu;

/**
 * The digits and the minus sign as `Intl` writes them in `locale`, in ASCII:
 * `−5` (Swedish), `१२` (Marathi).
 */
function toAsciiNumber(text: string, locale?: string): string {
  const out = text.replace(BIDI_MARK_RE, "").replace("\u2212", "-");
  if (out.search(NON_ASCII_DIGIT_RE) === -1) return out;
  let digits: string[];
  try {
    digits = [...getNumberFormat(locale, { useGrouping: false }).format(9876543210)].toReversed();
  } catch {
    return out;
  }
  return out.replace(NON_ASCII_DIGIT_RE, (d) => (digits.includes(d) ? `${digits.indexOf(d)}` : d));
}

/**
 * Parse a user-typed decimal string. Returns the canonical decimal
 * (no thousands separator, "." as decimal separator) or `null` if invalid.
 * The decimal separator is the locale's; the other one of "." and "," counts as it, too, unless
 * the locale groups digits with it: `"12,5"` is `null` in en-US, `"12.5"` in de-DE.
 * Strips the locale thousands separator, in the locale's grouping
 * (`12,34,567.5` in en-IN) or in thousands. Reads what `Intl.NumberFormat`
 * writes for the locale, its digits and minus sign included. Preserves sign.
 * Does NOT enforce scale. `currency`: the number is an amount in it, whose separators
 * may be others ({@link getDecimalSeparator}); text with those of the other kind is read, too.
 */
export function parseDecimalInput(raw: string, locale?: string, currency?: string): string | null {
  if (typeof raw !== "string") return null;
  const text = toAsciiNumber(raw, locale).trim();
  if (text === "") return null;
  const own = separatorsOf(locale, currency);
  const others = otherSeparatorsOf(locale, own);
  // `1.234` from an Austrian is no decimal, also where a space would group it.
  const grouped = others.find((one) => one.group !== own.decimal && isGroupedBy(text, one));
  if (grouped) return readDecimal(text, locale, grouped);
  for (const separators of [own, ...others]) {
    const out = readDecimal(text, locale, separators);
    if (out !== null) return out;
  }
  return null;
}

/** Whether `text` is a number in thousands, grouped by the sign of `separators`. */
function isGroupedBy(text: string, { group, decimal }: Separators): boolean {
  const [head = "", ...tail] = text.replace(/^[+-]/, "").split(decimal);
  const [first = "", ...groups] = head.split(group);
  return (
    group !== "" &&
    tail.length <= 1 &&
    /^\d{1,3}$/.test(first) &&
    groups.length > 0 &&
    groups.every((digits) => /^\d{3}$/.test(digits))
  );
}

function readDecimal(
  text: string,
  locale: string | undefined,
  { decimal: decSep, group: thouSep }: Separators,
): string | null {
  // Swiss keyboards have the straight one.
  const trimmed = isApostrophe(thouSep) ? text.replace(/['\u2019]/g, thouSep) : text;

  // Sign: only at the very start, optional. Reject any other "-".
  let sign: "" | "-" = "";
  let body = trimmed;
  if (body.startsWith("-")) {
    sign = "-";
    body = body.slice(1);
  } else if (body.startsWith("+")) {
    body = body.slice(1);
  }
  if (body.length === 0) return null;
  if (body.includes("-") || body.includes("+")) return null;

  // Strip the locale-grouping char (treat as thousands separator). Validate
  // grouping shape on the integer side — the locale's own, or thousands
  // (`\d{1,3}(sep\d{3})+`), else it's a stray decimal-style separator and we
  // should refuse, not silently collapse "1,2.3,4" into "12.34".
  if (thouSep && body.includes(thouSep)) {
    const decIdx = body.indexOf(decSep);
    const headRaw = decIdx === -1 ? body : body.slice(0, decIdx);
    const tail = decIdx === -1 ? "" : body.slice(decIdx);
    // Reject stray grouping char in the decimal tail.
    if (tail.includes(thouSep)) return null;
    const groups = headRaw.split(thouSep);
    const digits = groups.join("");
    const thousands = groups.every((g, i) =>
      i === 0 ? g.length >= 1 && g.length <= 3 : g.length === 3,
    );
    if (!/^\d+$/.test(digits) || (!thousands && groupBy(thouSep, digits, locale) !== headRaw))
      return null;
    body = `${digits}${tail}`;
  }
  // Cross-locale convenience: also strip internal whitespace chars (some
  // locales group with plain space / NBSP / NNBSP). Already trimmed at edges.
  body = body.replace(WHITESPACE_GROUP_RE, "");

  // Replace the locale decimal separator with "." for canonicalisation.
  // ALSO accept the opposite separator as a kindness — bank apps often
  // paste from clipboards where the user can't predict the locale.
  if (decSep !== ".") {
    // Neither "." nor "," (Arabic "٫").
    if (decSep !== ",") body = body.replace(decSep, ".");
    // Locale uses "," for decimal. Multiple "," instances → ambiguous.
    if ((body.match(/,/g)?.length ?? 0) > 1) return null;
    if (body.includes(".") && body.includes(",")) return null;
    if (body.includes(",")) {
      body = body.replace(",", ".");
    }
    // If only "." appears in a comma-decimal locale (cross-paste from en-US),
    // we accept it as-is — already canonical.
  } else {
    // Locale uses "." for decimal. If "," remained after grouping-strip, it's
    // a cross-paste decimal IFF no "." is present. Otherwise reject.
    if (body.includes(",")) {
      if (body.includes(".")) return null;
      if ((body.match(/,/g)?.length ?? 0) > 1) return null;
      body = body.replace(",", ".");
    }
  }

  // Validate shape: optional digits, optional ".", optional digits.
  // Reject "12.34.56" (multiple separators), "abc", "", "--1", "1.2.3".
  if (!/^\d*\.?\d*$/.test(body)) return null;
  if (body === "" || body === ".") return null;

  // Drop trailing decimal point — "1234." → "1234".
  if (body.endsWith(".")) body = body.slice(0, -1);
  // Drop leading "." → ".5" → "0.5"
  if (body.startsWith(".")) body = `0${body}`;

  // Drop redundant leading zeros — "007" → "7", "0.5" stays, "0" stays.
  const dot = body.indexOf(".");
  if (dot === -1) {
    body = body.replace(/^0+(\d)/, "$1");
  } else {
    const head = body.slice(0, dot);
    const tail = body.slice(dot);
    body = `${head.replace(/^0+(\d)/, "$1")}${tail}`;
  }

  // Negative zero is just zero.
  if (sign === "-" && /^0+(\.0+)?$/.test(body)) sign = "";

  return `${sign}${body}`;
}

/**
 * Enforce a fractional-digit count by truncating or padding. String-only —
 * no float arithmetic. Default behaviour truncates (no rounding) so digits
 * the user typed can't silently shift. Pass `roundHalfUp: true` to round.
 *
 *   enforceScale("12.345", 2) → "12.34"  (truncate)
 *   enforceScale("12.3", 4)   → "12.3000" (pad)
 *   enforceScale("12", 0)     → "12"
 *   enforceScale("12.99", 0)  → "12" (no rounding)
 */
export function enforceScale(
  s: string,
  scale: number | undefined,
  opts?: { roundHalfUp?: boolean },
): string {
  if (typeof s !== "string" || s === "") return s;
  if (scale === undefined || scale < 0) return s;

  const parts = splitDecimalString(s);
  if (scale === 0) {
    if (opts?.roundHalfUp && parts.decimal.length > 0 && parts.decimal[0]! >= "5") {
      const bumped = addOne(parts.integer);
      return joinDecimalString({ sign: parts.sign, integer: bumped, decimal: "" });
    }
    return joinDecimalString({ sign: parts.sign, integer: parts.integer, decimal: "" });
  }
  if (parts.decimal.length === scale) return joinDecimalString(parts);
  if (parts.decimal.length < scale) {
    return joinDecimalString({
      sign: parts.sign,
      integer: parts.integer,
      decimal: parts.decimal.padEnd(scale, "0"),
    });
  }
  // Truncate.
  let head = parts.decimal.slice(0, scale);
  const dropped = parts.decimal.slice(scale);
  let integer = parts.integer;
  if (opts?.roundHalfUp && dropped.length > 0 && dropped[0]! >= "5") {
    const bumpedFrac = addOne(head);
    if (bumpedFrac.length > head.length) {
      // Overflow into the integer half (e.g. "9.99" scale=1 → "10.0").
      integer = addOne(integer);
      head = "0".repeat(scale);
    } else {
      head = bumpedFrac;
    }
  }
  return joinDecimalString({ sign: parts.sign, integer, decimal: head });
}

function addOne(digits: string): string {
  if (digits === "") return "1";
  const out: string[] = digits.split("");
  let i = out.length - 1;
  let carry = 1;
  while (i >= 0 && carry > 0) {
    const d = (out[i]!.charCodeAt(0) - 48 + carry) | 0;
    if (d >= 10) {
      out[i] = "0";
      carry = 1;
    } else {
      out[i] = String.fromCharCode(d + 48);
      carry = 0;
    }
    i -= 1;
  }
  if (carry > 0) out.unshift("1");
  return out.join("");
}

export function splitDecimalString(s: string): DecimalParts {
  if (typeof s !== "string" || s === "") return { sign: "", integer: "0", decimal: "" };
  let sign: "" | "-" = "";
  let body = s;
  if (body.startsWith("-")) {
    sign = "-";
    body = body.slice(1);
  } else if (body.startsWith("+")) {
    body = body.slice(1);
  }
  if (body === "") return { sign: "", integer: "0", decimal: "" };
  const dot = body.indexOf(".");
  let integer: string;
  let decimal: string;
  if (dot === -1) {
    integer = body;
    decimal = "";
  } else {
    integer = body.slice(0, dot);
    decimal = body.slice(dot + 1);
  }
  if (integer === "") integer = "0";
  // Strip leading zeros while keeping at least one digit.
  integer = integer.replace(/^0+(\d)/, "$1");
  if (sign === "-" && integer === "0" && !decimal.replace(/0/g, "")) sign = "";
  return { sign, integer, decimal };
}

export function joinDecimalString(parts: DecimalParts): string {
  const integer = parts.integer === "" ? "0" : parts.integer;
  const decimal = parts.decimal;
  const body = decimal === "" ? integer : `${integer}.${decimal}`;
  return `${parts.sign}${body}`;
}

// ── Display formatter (canonical, used by cell + form) ────────

/**
 * A decimal as text in `locale`: with a `currency`, as money; else with
 * `scale` fraction digits and the `unit`. Money is never cut: every digit of
 * the value shows, padded to at least `scale`, else the currency's own digits
 * (`"12.5"` → `$12.50`, `"12.505"` stays `$12.505`).
 */
export function formatDecimalForDisplay(opts: FormatDecimalOptions): string {
  const {
    value,
    scale,
    locale,
    currency,
    unit,
    useGrouping = currency !== undefined || unit !== undefined || scale !== undefined,
  } = opts;
  if (value === null || value === undefined || value === "") return "";

  // Always canonicalise to a string. Numbers go through `String()` rather
  // than `toFixed()` because we want the raw representation; scale padding
  // happens via `enforceScale` below.
  let canonical: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return "";
    canonical = String(value);
  } else {
    canonical = value;
  }

  // Non-decimal input (e.g. legacy DB row carrying "n/a") — pass through
  // verbatim so malformed values stay visible instead of silently blanking.
  if (!/^[+-]?\d*(\.\d*)?$/.test(canonical) || canonical === "." || canonical === "-") {
    return canonical;
  }

  if (currency) {
    const parts = splitDecimalString(canonical);
    // 100 is Intl's maximum.
    const digits = Math.min(
      Math.max(scale ?? getCurrencyDecimals(currency, locale) ?? 0, parts.decimal.length),
      100,
    );
    // Intl paints the currency from the canonical TEXT (a numeric string is
    // formatted exactly — through a JS number, more than 15 significant digits
    // would round). `Number()` only checks that it is a finite number.
    if (Number.isFinite(Number(canonical))) {
      try {
        const fmt = getNumberFormat(locale, {
          style: "currency",
          currency,
          currencyDisplay: "narrowSymbol",
          minimumFractionDigits: digits,
          maximumFractionDigits: digits,
          useGrouping,
        });
        return fmt.format(canonical as Intl.StringNumericLiteral);
      } catch {
        // fall through
      }
    }
    // Fallback when Intl rejects the currency code.
    return `${currency} ${formatPlain(parts, digits, locale, useGrouping)}`;
  }

  // Pad/truncate to `scale` first so display is deterministic.
  const base = formatPlain(
    splitDecimalString(enforceScale(canonical, scale)),
    scale,
    locale,
    useGrouping,
    opts.separatorsOf,
  );
  return unit ? `${base} ${unit}` : base;
}

function formatPlain(
  parts: DecimalParts,
  scale: number | undefined,
  locale: string | undefined,
  useGrouping: boolean,
  currency?: string,
): string {
  const intStr = useGrouping ? groupInteger(parts.integer, locale, currency) : parts.integer;
  const decStr =
    scale !== undefined && scale >= 0
      ? parts.decimal.padEnd(scale, "0").slice(0, scale)
      : parts.decimal;
  const decSep = getDecimalSeparator(locale, currency);
  const body = decStr.length > 0 ? `${intStr}${decSep}${decStr}` : intStr;
  return `${parts.sign}${body}`;
}

/**
 * Insert the locale's thousands separator into a plain integer string, in the
 * locale's groups (`1,234,567`; `12,34,567` in en-IN). `currency`: in an amount.
 * Pure string-based — no float math, handles arbitrary length.
 */
export function groupInteger(integer: string, locale?: string, currency?: string): string {
  return groupBy(getThousandsSeparator(locale, currency), integer, locale);
}

function groupBy(sep: string, integer: string, locale: string | undefined): string {
  if (!sep) return integer;
  if (integer.length <= 3) return integer;
  const out: string[] = [];
  let i = integer.length;
  let size = 3;
  while (i > size) {
    out.unshift(integer.slice(i - size, i));
    i -= size;
    size = secondaryGroupSize(locale);
  }
  out.unshift(integer.slice(0, i));
  return out.join(sep);
}
