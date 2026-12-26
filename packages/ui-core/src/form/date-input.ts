import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { dateTypeOfTags, soleValueMember, toDate } from "@atscript/ui";
import { computed, type ComputedRef } from "../reactivity";

/**
 * Storage convention — atscript marks date-bearing fields with the
 * `number.timestamp` primitive (epoch-ms numbers). The default form
 * components mirror the cell-side rule: accept `Date | number | string`
 * for read, commit back as `number` (epoch-ms) when storage is numeric,
 * else commit text in the stored type's format (see {@link createDateInput}).
 *
 * `<input type="date">` uses `YYYY-MM-DD`,
 * `<input type="datetime-local">` uses `YYYY-MM-DDTHH:mm`,
 * `<input type="time">` uses `HH:mm`. The HTML5 spec treats these as
 * locale-agnostic strings — we must produce them deterministically.
 */

/** The value a date field can hold. */
export type DateInputValue = number | string | Date | null | undefined;

export interface UseAsDateOptions {
  modelValue: () => DateInputValue;
  /** Variant: `'date'` (default), `'datetime'`, `'time'`. Drives both parse and serialize. */
  kind: "date" | "datetime" | "time";
  /**
   * The field's type: a `string`-stored date (`string.day`, `string.date`, `string.isoDate`)
   * commits text even while it is unset. Without it — or for a field of another
   * type — the value it holds decides.
   */
  prop?: TAtscriptAnnotatedType;
  /** Commit the parsed value. Text when the field stores text (see `prop`) or holds a string — in its stored type's format: the ISO instant (`toISOString()`) for a `string.isoDate`, `YYYY-MM-DD` for a `string.day` or `string.date`, else the input's own text — numeric epoch-ms otherwise. `null` clears. */
  onCommit: (value: number | string | null) => void;
}

export interface UseAsDateReturn {
  /** HTML5 input type — `'date' | 'datetime-local' | 'time'`. */
  inputType: "date" | "datetime-local" | "time";
  /** The `value` of the input: empty while the field is not set. */
  displayValue: ComputedRef<string>;
  /** Takes the input's text at its `change` or `input` event, and commits it as the field stores it. */
  setFromInput: (raw: string) => void;
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * A value (read by core `toDate`) on the local clock — the clock a native date
 * input edits: a value with a time as it reads there, a date-only one at local
 * midnight of its calendar day, so every zone shows the same day.
 */
function onLocalClock(v: unknown): Date | undefined {
  const read = toDate(v);
  if (!read?.dateOnly) return read?.date;
  const d = read.date;
  const local = new Date(2000, 0, 1);
  // `setFullYear`: the constructor reads the years 0–99 as 19xx.
  local.setFullYear(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return local;
}

/**
 * Format a Date for `<input type="date|datetime-local">`. Renders in the
 * user's local timezone — matching browser-native behaviour for the
 * underlying input element. Storage epoch-ms remains UTC.
 */
function formatLocal(d: Date, kind: "date" | "datetime"): string {
  // Four digits, as the input reads them: a year being typed is `0002`, then `0020`.
  const y = String(d.getFullYear()).padStart(4, "0");
  const m = pad2(d.getMonth() + 1);
  const day = pad2(d.getDate());
  if (kind === "date") return `${y}-${m}-${day}`;
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  return `${y}-${m}-${day}T${hh}:${mm}`;
}

/** Extract HH:mm from an epoch-ms number / Date / ISO string. */
function formatTime(v: DateInputValue): string {
  // Bare "HH:mm" or "HH:mm:ss" — pass through (truncated to HH:mm): `Date` can't
  // read a time of day alone.
  if (typeof v === "string" && /^\d{1,2}:\d{2}(:\d{2})?$/.test(v)) {
    const [hh, mm] = v.split(":");
    return `${pad2(Number(hh))}:${mm}`;
  }
  const d = onLocalClock(v);
  if (!d) return "";
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/**
 * The state behind a date, a datetime or a time input. Pick the variant
 * via `kind`. Conversion direction:
 *
 * - `'date'`: epoch-ms ↔ `YYYY-MM-DD` (local TZ).
 *   Empty input commits `null`. Numeric storage commits epoch-ms (local
 *   midnight of the picked day, so it reads back as that day). A
 *   date-only value shows its calendar day in every zone (`toDate`).
 * - `'datetime'`: epoch-ms ↔ `YYYY-MM-DDTHH:mm` (local TZ).
 * - A string-stored field (`prop`, a `T | null` read through its value
 *   member) or one holding a `string` commits text in its stored type's
 *   format, whatever the input: a `string.isoDate` the picked
 *   moment's ISO instant, a `string.day` or `string.date` the picked day, other text the
 *   input's own.
 * - `'time'`: prev-string ↔ `HH:mm`. Numeric storage isn't meaningful
 *   for naked time-of-day, so we commit a string.
 */
export function createDateInput(opts: UseAsDateOptions): UseAsDateReturn {
  const t = opts.prop && (soleValueMember(opts.prop) ?? opts.prop).type;
  const stringStored = t?.kind === "" && t.designType === "string";
  const storedDate = stringStored ? dateTypeOfTags(t.tags) : undefined;
  const inputType: UseAsDateReturn["inputType"] =
    opts.kind === "datetime" ? "datetime-local" : opts.kind === "time" ? "time" : "date";

  const displayValue = computed<string>(() => {
    const v = opts.modelValue();
    if (opts.kind === "time") return formatTime(v);
    if (opts.kind === "date") {
      // A calendar day is written as it is: the local clock may have skipped that day.
      const read = toDate(v);
      if (read?.dateOnly) return read.date.toISOString().slice(0, 10);
    }
    const d = onLocalClock(v);
    if (!d) return "";
    return formatLocal(d, opts.kind === "datetime" ? "datetime" : "date");
  });

  function setFromInput(raw: string): void {
    if (raw === "") {
      opts.onCommit(null);
      return;
    }
    if (opts.kind === "time") {
      // HH:mm → string. Numeric storage isn't meaningful here.
      opts.onCommit(raw);
      return;
    }
    // `<input type="date">` / `datetime-local` give a deterministic string,
    // read on the local clock: what the user picked. Preserve the storage
    // shape: text in the stored type's format, else epoch ms.
    const d = onLocalClock(raw);
    if (!d) return;
    if (stringStored || typeof opts.modelValue() === "string") {
      opts.onCommit(
        storedDate === "datetime"
          ? d.toISOString()
          : storedDate === "date"
            ? raw.slice(0, 10)
            : raw,
      );
      return;
    }
    opts.onCommit(d.getTime());
  }

  return { inputType, displayValue, setFromInput };
}
