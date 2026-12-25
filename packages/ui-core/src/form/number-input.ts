import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { isExactNumberText, soleValueMember, splitDecimalString } from "@atscript/ui";
import { computed, ref, type ComputedRef, type Unit } from "../reactivity";
import { createDecimal, type Decimal, type UseAsDecimalOptions } from "./decimal";
import { createNumber, type UseAsNumberOptions, type UseAsNumberReturn } from "./number";
import {
  readNumberText,
  readsAfterComposition,
  readTypedText,
  selectOnFocus,
  typedText,
  writeText,
  type TypedNumber,
} from "./typed-number";

/** What an input for a whole number goes by, next to its value. */
export interface NumberTextOptions {
  /** The field's own prefix and suffix (`$`, `kg`): a pasted text may carry them. */
  prefix?: () => string | undefined;
  suffix?: () => string | undefined;
  /** While `true` the arrow keys step no value. */
  readonly?: () => boolean | undefined;
  /** Called when focus leaves the input. */
  onBlur?: () => void;
}

export interface NumberInputOptions extends UseAsNumberOptions, NumberTextOptions {}

/** The handlers take native events. */
export interface NumberText {
  /** What the input shows: the text as typed while it is edited, else the value. */
  editValue: ComputedRef<string>;
  onFocus: (e: FocusEvent) => void;
  onBlur: () => void;
  onInput: (e: Event) => void;
  /** Steps by 1 on ArrowUp / ArrowDown, which only a native number input does itself. */
  onKeydown: (e: KeyboardEvent) => void;
}

export interface NumberInput extends UseAsNumberReturn, NumberText {}

/** A number edited in one text input (`type="text"`, so it can hold what is typed on the way). */
export function createNumberInput(opts: NumberInputOptions): NumberInput {
  const number = createNumber(opts);
  function step(delta: number): void {
    const base = Number(number.rawValue.value);
    opts.onCommit((Number.isFinite(base) ? base : 0) + delta);
  }
  return { ...number, ...createNumberText(number, opts, step) };
}

export interface DecimalInputOptions extends UseAsDecimalOptions, NumberTextOptions {}

/** While started, it rounds the value to a shrinking scale (`createDecimal`). */
export interface DecimalInput extends Decimal, NumberText {}

/**
 * A decimal edited in one text input: what {@link createNumberInput} is for a number. No digit is
 * lost: a value kept as a string stays one, and an empty one becomes one. Digits typed past the
 * scale are left out.
 */
export function createDecimalInput(opts: DecimalInputOptions): DecimalInput {
  const decimal = createDecimal(opts);
  const { rawValue, scale, setFromParts } = decimal;
  function step(delta: number): void {
    // Not as a JS number, which would round it.
    const { sign, integer, decimal: fraction } = splitDecimalString(rawValue.value || "0");
    const held = BigInt(`${sign}${integer}${fraction}`);
    const next = held + BigInt(delta) * BigInt(10) ** BigInt(fraction.length);
    const digits = String(next)
      .replace("-", "")
      .padStart(fraction.length + 1, "0");
    const at = digits.length - fraction.length;
    setFromParts(next < 0 ? "-" : "", digits.slice(0, at), digits.slice(at));
  }
  function fit(typed: TypedNumber): TypedNumber {
    const max = scale.value;
    if (typed.decimal === undefined || (max > 0 && typed.decimal.length <= max)) return typed;
    return { ...typed, decimal: max > 0 ? typed.decimal.slice(0, max) : undefined };
  }
  return { ...decimal, ...createNumberText(decimal, opts, step, fit) };
}

/** Whether a number field keeps the exact text of its number (`decimal`, `long`), not a JS number. */
export function storesNumberText(prop: TAtscriptAnnotatedType | undefined): boolean {
  return isExactNumberText(prop && (soleValueMember(prop) ?? prop));
}

/**
 * The one input of a number field, by what the field stores (`prop`): a number, or the exact text
 * of a `decimal` or a `long`. Without a `prop`: a number.
 */
export function createFieldNumberInput(
  prop: TAtscriptAnnotatedType | undefined,
  opts: Omit<DecimalInputOptions, "onCommit"> & {
    onCommit: (value: string | number | null) => void;
  },
): NumberInput & Unit {
  if (!storesNumberText(prop)) return { ...createNumberInput(opts), start: () => () => {} };
  const isLong =
    ((soleValueMember(prop!) ?? prop!).type as { designType?: string }).designType === "long";
  return createDecimalInput(isLong ? { ...opts, scale: () => 0, storageScale: () => 0 } : opts);
}

function createNumberText(
  number: UseAsNumberReturn,
  opts: NumberTextOptions,
  step: (delta: number) => void,
  /** Leaves out the digits that the value has no place for. */
  fit: (typed: TypedNumber) => TypedNumber = (typed) => typed,
): NumberText {
  const { decimalSeparator, thousandsSeparator, displayValue, rawValue, setFromInput } = number;

  // The text as typed, while focused: the number it commits cannot hold it all (`10.` on the
  // way to `10.7`, `1.0`, `1,234`, `-`). Shown while the value still is the one it committed, so an
  // outside change shows instead.
  const draft = ref<{ text: string; value: string }>();
  // Without grouping while it is edited: `1,234` less a digit is no number any more.
  const focused = ref(false);
  const plainValue = computed(() => rawValue.value.replace(".", decimalSeparator.value));

  const editValue = computed(() => {
    if (draft.value?.value === rawValue.value) return draft.value.text;
    return focused.value ? plainValue.value : displayValue.value;
  });

  function onFocus(e: FocusEvent): void {
    focused.value = true;
    // Now, not at the next render: a new text would drop the selection.
    if (e.target) writeText(e.target as HTMLInputElement, editValue.value);
    selectOnFocus(e);
  }

  function onBlur(): void {
    focused.value = false;
    draft.value = undefined;
    opts.onBlur?.();
  }

  function onInput(e: Event): void {
    if (readsAfterComposition(e, onInput)) return;
    const el = e.target as HTMLInputElement;
    const decimal = decimalSeparator.value;
    const format = {
      decimal,
      group: thousandsSeparator.value,
      prefix: opts.prefix?.(),
      suffix: opts.suffix?.(),
    };
    let text = readTypedText(el, (e as InputEvent).data, format);
    // no number (yet): the value stays
    const typed = readNumberText(text, format);
    const fitting = typed && fit(typed);
    if (fitting !== typed) {
      const caret = el.selectionStart ?? el.value.length;
      text = typedText(fitting!, decimal);
      writeText(el, text, Math.min(caret, text.length));
    } else writeText(el, text);
    if (fitting) setFromInput(/\d/.test(text) ? typedText(fitting, decimal) : "");
    draft.value = { text, value: rawValue.value };
  }

  function onKeydown(e: KeyboardEvent): void {
    const delta = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!delta || opts.readonly?.()) return;
    e.preventDefault();
    step(delta);
  }

  return { editValue, onFocus, onBlur, onInput, onKeydown };
}
