import {
  enforceScale,
  formatDecimalForDisplay,
  getDecimalSeparator,
  getThousandsSeparator,
  groupInteger,
  groupSignsOf,
  joinDecimalString,
  parseDecimalInput,
  splitDecimalString,
  preserveShape,
} from "@atscript/ui";
import { computed, type ComputedRef, type Unit } from "../reactivity";
import { createWatcher } from "../units";

export interface UseAsDecimalOptions {
  /** Read the current value. Storage shape is preserved on commit. */
  modelValue: () => string | number | null | undefined;
  /**
   * The declared display + edit scale (`TAsComponentProps.scale`). The input
   * widens it to the digits the value holds, up to `storageScale` when set; a typed
   * value is cut to that (a paste of "10.99" into a JPY field holding a whole
   * amount keeps "10").
   */
  scale?: () => number | undefined;
  /**
   * Storage cap (DB column scale). Outgoing strings are padded to this
   * regardless of `scale` — display can be tighter than storage. When
   * absent, nothing caps the value's digits.
   */
  storageScale?: () => number | undefined;
  /** The locale to write it in; default: that of the app's numbers (`formatLocaleOf`), else the browser's. */
  locale?: () => string | undefined;
  /** The currency of an amount: some countries write other separators in amounts. */
  currency?: () => string | undefined;
  /** Commit handler — receives the new value in the same shape as `modelValue()`. */
  onCommit: (value: string | number | null) => void;
}

export interface UseAsDecimalReturn {
  /**
   * Effective display + edit scale: the declared `scale` (else `storageScale`,
   * else 2), widened to the digits the value holds, up to `storageScale` when set — a
   * stored digit is never cut on display or edit.
   */
  scale: ComputedRef<number>;
  /** Storage cap (always populated; falls back to the effective `scale`). */
  storageScale: ComputedRef<number>;
  decimalSeparator: ComputedRef<string>;
  thousandsSeparator: ComputedRef<string>;
  /** Every sign that groups digits in what is typed: `thousandsSeparator`, in Austria `.` too. */
  groupSigns: ComputedRef<string>;

  // Value views — pick one for your render strategy:
  //   • `displayValue` for SINGLE-input renderers (customer swap with one
  //     editable string).
  //   • `parts` for SPLIT renderers like our default two-input SFC.
  //   • `rawValue` is the canonical store shape — used by both for commits.
  /** Single-input renderers: locale-formatted decimal "1,234.50" / "1 234,50". */
  displayValue: ComputedRef<string>;
  /** Canonical decimal "1234.50": no thousands, "." separator, padded to effective scale. */
  rawValue: ComputedRef<string>;
  /** Split renderers: integer is grouped per locale for display. */
  parts: ComputedRef<{ sign: "" | "-"; integer: string; decimal: string }>;

  // Commit paths
  /** Renderer received a complete typed value (single-input swap). */
  setFromInput: (raw: string) => void;
  /** Renderer captured the two halves separately (default two-input SFC). */
  setFromParts: (sign: "" | "-", integer: string, decimal: string) => void;
}

/** A decimal's state; while started, it re-rounds the value to a shrinking scale. */
export interface Decimal extends UseAsDecimalReturn, Unit {}

/** The fraction digits `v` holds, trailing zeros aside (`"0.1230"` → 3). */
function heldDigits(v: string | number | null | undefined): number {
  const text = typeof v === "number" ? String(v) : (v ?? "");
  return /\.(\d*?)0*$/.exec(text)?.[1]!.length ?? 0;
}

/**
 * The state of a decimal input, currency-agnostic: it operates on the model
 * with the scale given to it; prefix and suffix are the renderer's.
 *
 * Storage shape is preserved on commit — string `modelValue` commits a
 * string padded to `storageScale`; number `modelValue` commits a number.
 * A stored digit is never cut: a value with more digits than `scale` shows
 * and edits with them, up to `storageScale` when one is set (as a table cell
 * shows it). While started, a `scale` that shrinks below the model's precision while the
 * model stays (a switch to a currency with fewer digits) re-rounds +
 * re-commits it; a new model arriving with it (a load) is kept.
 */
export function createDecimal(opts: UseAsDecimalOptions): Decimal {
  const locale = computed(() => opts.locale?.());
  const currency = computed(() => opts.currency?.());

  // The declared scale (no metadata → 2, the most common money case), and the
  // effective display + edit one: the declared one, widened to the digits the
  // value holds (trailing zeros aside) up to the storage cap — without one, up
  // to Intl's 100. Outgoing values are padded to the cap, else the effective scale.
  const declaredScale = computed<number>(() => opts.scale?.() ?? opts.storageScale?.() ?? 2);
  const scale = computed<number>(() =>
    Math.max(
      declaredScale.value,
      Math.min(heldDigits(opts.modelValue()), opts.storageScale?.() ?? 100),
    ),
  );
  const storageScale = computed<number>(() => opts.storageScale?.() ?? scale.value);

  const decimalSeparator = computed(() => getDecimalSeparator(locale.value, currency.value));
  const thousandsSeparator = computed(() => getThousandsSeparator(locale.value, currency.value));
  const groupSigns = computed(() => groupSignsOf(locale.value, currency.value));

  // rawValue — canonical "." decimal at the effective scale. No auto-re-commit
  // during read; initial loads stay as-is in the model.
  const rawValue = computed<string>(() => {
    const v = opts.modelValue();
    if (v === null || v === undefined) return "";
    const s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : v;
    if (s === "") return "";
    return enforceScale(s, scale.value);
  });

  const displayValue = computed<string>(() => {
    if (rawValue.value === "") return "";
    return formatDecimalForDisplay({
      value: rawValue.value,
      scale: scale.value,
      locale: locale.value,
      // Form inputs always group for readability, even without scale/unit.
      useGrouping: true,
      separatorsOf: currency.value,
    });
  });

  const parts = computed<{ sign: "" | "-"; integer: string; decimal: string }>(() => {
    const raw = rawValue.value;
    if (raw === "") return { sign: "", integer: "", decimal: "" };
    const split = splitDecimalString(raw);
    return {
      sign: split.sign,
      integer: groupInteger(split.integer, locale.value, currency.value),
      decimal: split.decimal,
    };
  });

  function commit(canonical: string): void {
    const padded = enforceScale(canonical, storageScale.value);
    const shaped = preserveShape(opts.modelValue(), padded);
    opts.onCommit(shaped);
  }

  function setFromInput(raw: string): void {
    if (raw.trim() === "") {
      opts.onCommit(null);
      return;
    }
    const parsed = parseDecimalInput(raw, locale.value, currency.value);
    if (parsed === null) return;
    // Editing-precision: cut to the effective scale.
    const truncated = enforceScale(parsed, scale.value);
    commit(truncated);
  }

  function setFromParts(sign: "" | "-", integer: string, decimal: string): void {
    if (integer === "" && decimal === "") {
      opts.onCommit(null);
      return;
    }
    const intDigits = integer.replace(/\D/g, "");
    const decDigits = decimal.replace(/\D/g, "");
    const joined = joinDecimalString({
      sign,
      integer: intDigits === "" ? "0" : intDigits,
      decimal: decDigits,
    });
    const truncated = enforceScale(joined, scale.value);
    commit(truncated);
  }

  // Scale-shrink re-rounding watcher: fires only when the declared scale
  // *shrinks* below the model's actual precision while the model itself did
  // not change in that update — a currency switched on an existing amount
  // (raising scale never adds digits back). A load brings a new amount with
  // its currency in one update: it is kept as it is.
  const rounding = createWatcher([declaredScale, () => opts.modelValue()], (next, prev) => {
    const [newScale, v] = next;
    const [oldScale, oldV] = prev;
    if (v !== oldV || newScale >= oldScale) return;
    if (v === null || v === undefined) return;
    const s = typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : v;
    if (s === "") return;
    const parts = splitDecimalString(s);
    if (parts.decimal.length <= newScale) return;
    const truncated = enforceScale(s, newScale);
    const padded = enforceScale(truncated, opts.storageScale?.() ?? newScale);
    const shaped = preserveShape(v, padded);
    opts.onCommit(shaped);
  });

  return {
    scale,
    storageScale,
    decimalSeparator,
    thousandsSeparator,
    groupSigns,
    displayValue,
    rawValue,
    parts,
    setFromInput,
    setFromParts,
    start: () => rounding.start(),
  };
}
