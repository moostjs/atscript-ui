import { computed, ref, type ComputedRef, type Ref } from "../reactivity";
import { displayValue, type ColumnDef, type UiT } from "@atscript/ui";
import {
  amountText,
  columnFilter,
  hasSecondValue,
  isTemporalKind,
  NULL_OPS,
  temporalKind,
  type ColumnFilterType,
  type FilterCondition,
} from "@atscript/ui-table";

type FilterValue = string | number | boolean;

export interface FilterInputOptions {
  column: () => ColumnDef;
  condition: () => FilterCondition;
  /** The column's filter kind. */
  filterType: () => ColumnFilterType;
  onChange: (condition: FilterCondition) => void;
  t: UiT;
}

/** The value input of one condition: one or two boxes, a yes / no choice, or a date with a time. */
export interface FilterInput {
  /** `false`: the condition takes no value (`is empty`). */
  needsInput: ComputedRef<boolean>;
  /** Two values: from and to. */
  isBetween: ComputedRef<boolean>;
  isTemporal: ComputedRef<boolean>;
  /** The time of day is part of the value. */
  timeOn: Ref<boolean>;
  /** Pads the values to midnight, or cuts them back to their day. */
  toggleTime: () => void;
  temporalInputType: ComputedRef<"date" | "datetime-local">;
  /** `type` and `step` of a text or number box. */
  inputAttrs: ComputedRef<{ type: string; step?: string }>;
  /** What a box shows: a number half typed stays there. */
  boxText: (index: number) => string;
  /** Text typed into a box. */
  type: (index: number, text: string) => void;
  /** A value picked in a date input. */
  setValue: (index: number, value: FilterValue) => void;
  boolOptions: ComputedRef<{ key: string; label: string }[]>;
  selectBool: (key: string) => void;
}

export function createFilterInput(opts: FilterInputOptions): FilterInput {
  const { column, condition, filterType } = opts;
  const change = (value: FilterCondition["value"]) => opts.onChange({ ...condition(), value });

  // On while a value has a time already (a link, a preset): the value's shape carries it.
  const timeOn = ref(
    filterType() === "datetime" && condition().value.some((v) => temporalKind(v) === "minute"),
  );

  function setValue(index: number, value: FilterValue) {
    const next = [...condition().value];
    next[index] = value;
    change(next);
  }

  /** The value typed text filters by; an empty box or no value of the column: none, never `0`. */
  function parse(text: string): FilterValue {
    const isTyped = filterType() === "number" || filterType() === "ref" || !!column().format;
    return isTyped ? (columnFilter(column()).coerce(text, condition().type) ?? "") : text;
  }
  // What was typed into each box. A partial number (`-` on the way to `-5`), or half a UUID, filters by nothing but
  // stays in the box, until the condition's value is another one: a reset, a preset.
  const typed: string[] = [];

  return {
    needsInput: computed(() => !NULL_OPS.has(condition().type) && !columnFilter(column()).locked),
    isBetween: computed(() => hasSecondValue(condition().type)),
    isTemporal: computed(() => isTemporalKind(filterType())),
    timeOn,
    toggleTime() {
      const on = !timeOn.value;
      timeOn.value = on;
      change(
        condition().value.map((value) => {
          const kind = temporalKind(value);
          if (on && kind === "day") return `${String(value)}T00:00`;
          if (!on && kind === "minute") return String(value).slice(0, 10);
          return value;
        }),
      );
    },
    temporalInputType: computed(() =>
      filterType() === "datetime" && timeOn.value ? "datetime-local" : "date",
    ),
    // A long is a text box: a number box steps and validates in doubles, and a numeric keyboard
    // has no minus sign on some phones.
    inputAttrs: computed(() => {
      const { valueKind, minorDigits } = column();
      if (filterType() !== "number" || valueKind === "long") return { type: "text" };
      // An amount in the smallest unit is typed in the main one: 19.99.
      const hasPoint = valueKind === "decimal" || !!minorDigits;
      const step = hasPoint ? "any" : valueKind === "integer" ? "1" : undefined;
      return { type: "number", step };
    }),
    boxText(index) {
      const value = condition().value[index] ?? "";
      const text = typed[index];
      if (text !== undefined && parse(text) === value) return text;
      return amountText(column(), value) ?? String(value);
    },
    type(index, text) {
      typed[index] = text;
      setValue(index, parse(text));
    },
    setValue,
    boolOptions: computed(() =>
      [true, false].map((value) => ({
        key: String(value),
        label: displayValue(column(), value, { t: opts.t })!,
      })),
    ),
    selectBool: (key) => change([key === "true"]),
  };
}
