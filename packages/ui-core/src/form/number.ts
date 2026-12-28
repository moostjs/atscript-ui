import {
  getDecimalSeparator,
  getThousandsSeparator,
  groupSignsOf,
  parseDecimalInput,
} from "@atscript/ui";
import { computed, type ComputedRef } from "../reactivity";

export interface UseAsNumberOptions {
  /** Read the current value. May be a string when authored externally; commit is always a `number` or `null`. */
  modelValue: () => string | number | null | undefined;
  /** The locale to write it in; default: that of the app's numbers (`formatLocaleOf`), else the browser's. */
  locale?: () => string | undefined;
  /** The currency of an amount: some countries write other separators in amounts. */
  currency?: () => string | undefined;
  /** Commit handler — receives a parsed `number`, or `null` for empty input. */
  onCommit: (value: number | null) => void;
}

export interface UseAsNumberReturn {
  decimalSeparator: ComputedRef<string>;
  thousandsSeparator: ComputedRef<string>;
  /** Every sign that groups digits in what is typed: `thousandsSeparator`, in Austria `.` too. */
  groupSigns: ComputedRef<string>;
  /**
   * Single-input renderers: raw model value with the locale decimal
   * separator swap. No Intl grouping, no padding, no truncation — numbers
   * aren't precision-critical the way decimals are.
   */
  displayValue: ComputedRef<string>;
  /** Canonical decimal ("." separator). Verbatim from the model — no scale enforcement. */
  rawValue: ComputedRef<string>;
  /** Renderer received a complete typed value. */
  setFromInput: (raw: string) => void;
}

/**
 * The state of a number edited in one input: currency-agnostic, scale-agnostic,
 * a plain number. Commits a `number` (or `null` for empty input): there is no
 * precision-preservation reason to ship a string the way decimals do.
 */
export function createNumber(opts: UseAsNumberOptions): UseAsNumberReturn {
  const locale = computed(() => opts.locale?.());
  const currency = computed(() => opts.currency?.());

  const decimalSeparator = computed(() => getDecimalSeparator(locale.value, currency.value));
  const thousandsSeparator = computed(() => getThousandsSeparator(locale.value, currency.value));
  const groupSigns = computed(() => groupSignsOf(locale.value, currency.value));

  const rawValue = computed<string>(() => {
    const v = opts.modelValue();
    if (v === null || v === undefined) return "";
    return typeof v === "number" ? (Number.isFinite(v) ? String(v) : "") : v;
  });

  const displayValue = computed<string>(() => {
    const s = rawValue.value;
    if (s === "") return "";
    const sep = decimalSeparator.value;
    return sep === "." ? s : s.replace(".", sep);
  });

  function setFromInput(raw: string): void {
    if (raw.trim() === "") {
      opts.onCommit(null);
      return;
    }
    const parsed = parseDecimalInput(raw, locale.value, currency.value);
    if (parsed === null) return;
    // `parsed` is a canonical decimal string with `.` separator —
    // `Number()` of it is always a finite number.
    opts.onCommit(Number(parsed));
  }

  return {
    decimalSeparator,
    thousandsSeparator,
    groupSigns,
    displayValue,
    rawValue,
    setFromInput,
  };
}
