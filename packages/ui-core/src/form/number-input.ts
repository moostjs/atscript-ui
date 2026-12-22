import { computed, ref, type ComputedRef } from "../reactivity";
import { createNumber, type UseAsNumberOptions, type UseAsNumberReturn } from "./number";
import {
  readNumberText,
  readsAfterComposition,
  readTypedText,
  selectAll,
  typedText,
  writeText,
} from "./typed-number";

export interface NumberInputOptions extends UseAsNumberOptions {
  /** The field's own prefix and suffix (`$`, `kg`): a pasted text may carry them. */
  prefix?: () => string | undefined;
  suffix?: () => string | undefined;
  /** While `true` the arrow keys step no value. */
  readonly?: () => boolean | undefined;
  /** Called when focus leaves the input. */
  onBlur?: () => void;
}

/** The handlers take native events. */
export interface NumberInput extends UseAsNumberReturn {
  /** What the input shows: the text as typed while it is edited, else the value. */
  editValue: ComputedRef<string>;
  onFocus: (e: FocusEvent) => void;
  onBlur: () => void;
  onInput: (e: Event) => void;
  /** Steps by 1 on ArrowUp / ArrowDown, which only a native number input does itself. */
  onKeydown: (e: KeyboardEvent) => void;
}

/** A number edited in one text input (`type="text"`, so it can hold what is typed on the way). */
export function createNumberInput(opts: NumberInputOptions): NumberInput {
  const number = createNumber(opts);
  const { decimalSeparator, thousandsSeparator, displayValue, rawValue, setFromInput } = number;

  // The text as typed, while focused: the number it commits cannot hold it all (`10.` on the
  // way to `10.7`, `1.0`, `1,234`, `-`). Shown while the value still is the one it committed, so an
  // outside change shows instead.
  const draft = ref<{ text: string; value: string }>();

  const editValue = computed(() =>
    draft.value?.value === rawValue.value ? draft.value.text : displayValue.value,
  );

  function onBlur(): void {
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
    const text = readTypedText(el, (e as InputEvent).data, format);
    writeText(el, text);
    // no number (yet): the value stays
    const typed = readNumberText(text, format);
    if (typed) setFromInput(/\d/.test(text) ? typedText(typed, decimal) : "");
    draft.value = { text, value: rawValue.value };
  }

  function onKeydown(e: KeyboardEvent): void {
    const delta = e.key === "ArrowUp" ? 1 : e.key === "ArrowDown" ? -1 : 0;
    if (!delta || opts.readonly?.()) return;
    e.preventDefault();
    const base = Number(rawValue.value);
    opts.onCommit((Number.isFinite(base) ? base : 0) + delta);
  }

  return { ...number, editValue, onFocus: (e) => selectAll(e.target), onBlur, onInput, onKeydown };
}
