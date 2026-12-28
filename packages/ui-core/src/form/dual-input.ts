import { splitDecimalString } from "@atscript/ui";
import { computed, nextTick, ref, type ComputedRef, type Ref } from "../reactivity";
import {
  hasSeparator,
  isMinus,
  readNumberText,
  readTypedNumber,
  readTypedText,
  readsAfterComposition,
  selectAll,
  typedText,
  writeText,
  type NumberFormat,
  type TypedNumber,
} from "./typed-number";

/**
 * Keyboard plumbing for the bank-UX two-input pattern (integer + decimal
 * halves joined by a separator pill): arrow bridge, digit overwrite, and a typed or pasted
 * separator that splits the number.
 *
 * The `input` events say what was typed — a soft keyboard, a predicted word or
 * an input method sends no usable `keydown`; `keydown` only moves between the
 * halves, flips the sign and overwrites decimals.
 *
 * It is render-agnostic: it exposes the input refs, edit-state and the event
 * handlers (native events) wired to a `setFromParts` / `setFromInput` callback
 * pair; the renderer owns the layout and the value model.
 */
export interface UseAsDualInputOptions {
  /** Effective scale (max digits in the decimal half). 0 → no decimal half. */
  scale: () => number;
  /** The locale's decimal separator. A typed `.` or `,` starts the decimals too. */
  decimalSeparator: () => string;
  /**
   * The locale's grouping separator, or all signs that group digits (`groupSigns`): a whole text
   * inserted at once (`1,234`) is read with it. Left out: the other one of `.` and `,`.
   */
  thousandsSeparator?: () => string;
  /** The field's own prefix and suffix (`$`, `kg`): a pasted text may carry them. */
  prefix?: () => string | undefined;
  suffix?: () => string | undefined;
  /** While `true`, no key, paste or input changes the value; the arrow keys still move. */
  readonly?: () => boolean | undefined;
  /** Read the current parts: the model stays the caller's. */
  parts: () => { sign: "" | "-"; integer: string; decimal: string };
  /** Read the canonical "X.YZ" string — used by paste/bridge to know current state. */
  rawValue: () => string;
  /** Commit a fresh split. Pure callback into the parent's state machine. */
  setFromParts: (sign: "" | "-", integer: string, decimal: string) => void;
  /** Commit a whole number text (a paste), ungrouped, with the locale's decimal separator. */
  setFromInput: (raw: string) => void;
  /** Called from `onBlurAll` after focus leaves both inputs. */
  onBlur?: () => void;
}

export interface UseAsDualInputReturn {
  integerInput: Ref<HTMLInputElement | null>;
  decimalInput: Ref<HTMLInputElement | null>;
  /** Display string for the integer half — un-grouped while focused, grouped on blur. */
  integerDisplay: ComputedRef<string>;
  /** Display string for the decimal half — owns the suppression rules. */
  decimalDisplay: ComputedRef<string>;
  /** True while either input has focus. */
  focusActive: Ref<boolean>;
  onIntegerFocus: (e?: FocusEvent) => void;
  onDecimalFocus: (e?: FocusEvent) => void;
  onBlurAll: (e: FocusEvent) => void;
  onIntegerInput: (e: Event) => void;
  onIntegerKeydown: (e: KeyboardEvent) => void;
  onIntegerPaste: (e: ClipboardEvent) => void;
  onDecimalInput: (e: Event) => void;
  onDecimalKeydown: (e: KeyboardEvent) => void;
  onDecimalPaste: (e: ClipboardEvent) => void;
}

/** Decimals without the zeros at their end, which change no number. */
const significant = (decimals: string) => digitsOnly(decimals).replace(/0+$/, "");

function digitsOnly(s: string): string {
  return s.replace(/\D/g, "");
}

export function createDualInput(opts: UseAsDualInputOptions): UseAsDualInputReturn {
  const integerInput = ref<HTMLInputElement | null>(null);
  const decimalInput = ref<HTMLInputElement | null>(null);

  const focusActive = ref(false);
  // Tracks whether the user has typed into the decimal half this session.
  // Without this, typing "4" in integer canonicalises to "4.00" and the
  // decimal half would render "00" under fingers that haven't touched it.
  const decimalDirty = ref(false);
  // While decimal is being edited, hold the user's literal input. The
  // value is canonicalised for storage; without this buffer, re-renders
  // would fight the cursor with auto-padding.
  const decimalEdit = ref<string | null>(null);

  // The integer half the user emptied while the decimal half still holds digits: it
  // stays empty (not "0") while focus is in the pair, so emptying the decimals next
  // empties the field — both halves read empty.
  const integerCleared = ref(false);
  const integerShownEmpty = (integer: string) => integerCleared.value && /^0*$/.test(integer);

  // The integer input's text where the value cannot say it, and the number it was read as: the
  // sign of an empty or zero amount (`-`, `-0`), and all that is typed at scale 0, where this
  // input holds the whole text (`1,234`; `13.75` in whole yen holds 13). Shown while the value
  // still is that number, so an outside change shows instead.
  const integerDraft = ref<{ text: string; typed: TypedNumber } | null>(null);
  const draft = computed(() => {
    if (!integerDraft.value) return null;
    const { typed } = integerDraft.value;
    const raw = opts.rawValue();
    const p = splitDecimalString(raw);
    const zero = /^[-0.]*$/.test(raw);
    const holds =
      p.integer === (typed.integer.replace(/^0+(?=\d)/, "") || "0") &&
      (zero || p.sign === typed.sign);
    return holds ? integerDraft.value : null;
  });

  const format = (): NumberFormat => ({
    decimal: opts.decimalSeparator(),
    group: opts.thousandsSeparator?.(),
    prefix: opts.prefix?.(),
    suffix: opts.suffix?.(),
  });

  const integerDisplay = computed(() => {
    const parts = opts.parts();
    if (focusActive.value) {
      if (draft.value) return draft.value.text;
      const raw = opts.rawValue();
      if (raw === "") return "";
      const p = splitDecimalString(raw);
      if (integerShownEmpty(p.integer)) return "";
      return `${p.sign}${p.integer}`;
    }
    return parts.sign + parts.integer;
  });

  const decimalDisplay = computed(() => {
    const raw = opts.rawValue();
    const parts = opts.parts();
    // Shown while the value has these decimals, so an outside change shows instead.
    const edit = decimalEdit.value;
    if (edit !== null && significant(edit) === significant(raw && parts.decimal)) return edit;
    if (raw === "") return "";
    const d = parts.decimal;
    if (!/^0*$/.test(d)) return d;
    const isZeroShaped = /^-?0*$/.test(parts.integer);
    if (focusActive.value && !decimalDirty.value) return "";
    if (isZeroShaped && !decimalDirty.value) return "";
    return d;
  });

  // While the keyboard bridge (an arrow key, a typed separator, Backspace) moves the focus to the
  // other half: it places the caret itself. Any other focus selects, also Tab or a click from there.
  let bridging = false;
  function bridgeTo(el: HTMLInputElement): void {
    bridging = true;
    el.focus();
    bridging = false;
  }

  function onIntegerFocus(e?: FocusEvent): void {
    focusActive.value = true;
    decimalEdit.value = null;
    if (bridging || !e?.target) return;
    // Now, not at the next render: a new text would drop the selection.
    writeText(e.target as HTMLInputElement, integerDisplay.value);
    selectAll(e.target);
  }

  function onDecimalFocus(e?: FocusEvent): void {
    focusActive.value = true;
    const parts = opts.parts();
    const d = parts.decimal;
    const i = parts.integer;
    const isZeroShaped = i === "" || /^-?0*$/.test(i);
    if (/^0*$/.test(d) && (isZeroShaped || !decimalDirty.value)) {
      decimalEdit.value = "";
    } else {
      decimalEdit.value = d;
    }
    if (bridging || !e?.target) return;
    writeText(e.target as HTMLInputElement, decimalDisplay.value);
    selectAll(e.target);
  }

  function onBlurAll(e: FocusEvent): void {
    const next = e.relatedTarget as HTMLElement | null;
    // `next` first: at scale 0 there is no decimal half, and focus may go to nothing.
    if (next && (next === integerInput.value || next === decimalInput.value)) return;
    focusActive.value = false;
    integerCleared.value = false;
    integerDraft.value = null;
    decimalDirty.value = false;
    decimalEdit.value = null;
    opts.onBlur?.();
  }

  function commitIntegerHalf({ sign, integer }: TypedNumber): void {
    // Both halves read empty (the decimal half hides its padding zeros): the field is
    // emptied, not set to zero — an optional field with no unset control relies on it.
    const curDec = integer === "" && decimalDisplay.value === "" ? "" : opts.parts().decimal;
    opts.setFromParts(sign, integer, curDec);
  }

  function commitDecimalHalf(rawDecimal: string): void {
    const decDigits = digitsOnly(rawDecimal).slice(0, opts.scale());
    const p = splitDecimalString(opts.rawValue());
    // Both halves read empty: the field is emptied, not set to zero.
    if (decDigits === "" && integerShownEmpty(p.integer)) {
      opts.setFromParts("", "", "");
      return;
    }
    opts.setFromParts(draft.value?.typed.sign ?? p.sign, p.integer, decDigits);
  }

  /** A whole number typed or pasted into either half: it replaces the value. */
  function commitNumber(typed: TypedNumber): void {
    integerCleared.value = false;
    integerDraft.value = null;
    decimalDirty.value = true;
    decimalEdit.value = null;
    opts.setFromInput(typedText(typed, opts.decimalSeparator()));
    void focusDecimal(opts.scale());
  }

  async function focusDecimal(at?: number): Promise<void> {
    await nextTick();
    const el = decimalInput.value;
    if (!el) return;
    bridgeTo(el);
    if (typeof at === "number") {
      const pos = Math.max(0, Math.min(at, el.value.length));
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        /* swallow */
      }
    } else {
      try {
        el.select();
      } catch {
        /* swallow */
      }
    }
  }

  async function focusInteger(atEnd: boolean): Promise<void> {
    await nextTick();
    const el = integerInput.value;
    if (!el) return;
    bridgeTo(el);
    if (atEnd) {
      const pos = el.value.length;
      try {
        el.setSelectionRange(pos, pos);
      } catch {
        /* swallow */
      }
    }
  }

  function onIntegerKeydown(e: KeyboardEvent): void {
    const el = e.target as HTMLInputElement;
    const sc = opts.scale();
    if (e.key === "ArrowRight" && el.selectionStart === el.value.length && sc > 0) {
      e.preventDefault();
      void focusDecimal(0);
      return;
    }
    if (e.key === "-" && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      if (!opts.readonly?.()) typeMinus(el);
    }
  }

  /**
   * A minus flips the sign, wherever it is typed; typed over the sign there is, it is that sign.
   * The digits it was typed over stay selected: the next one replaces them.
   */
  function typeMinus(el: HTMLInputElement): void {
    const before = el.value.length;
    const start = el.selectionStart ?? before;
    const end = el.selectionEnd ?? before;
    const sign = changeSign(start === 0 && end > 0);
    const text = integerDisplay.value;
    if (sign === undefined) {
      writeText(el, text, text.length);
      return;
    }
    writeText(el, text);
    if (start === end) return;
    const moved = (at: number) => Math.max(sign.length, at + text.length - before);
    el.setSelectionRange(moved(start), moved(end));
  }

  /**
   * Flips the sign of the value, or with `negative` makes it one. Returns the new one; `undefined`
   * for an empty or zero value, which holds no sign: it waits for the first digit.
   */
  function changeSign(negative = false): "" | "-" | undefined {
    const raw = opts.rawValue();
    const p = splitDecimalString(raw);
    if (/^[-0.]*$/.test(raw)) {
      const typed = { sign: "-", integer: "", decimal: undefined } as const;
      const isNegative = draft.value?.typed.sign === "-";
      integerDraft.value = isNegative && !negative ? null : { text: "-", typed };
      return undefined;
    }
    integerDraft.value = null;
    const sign = p.sign === "-" && !negative ? "" : "-";
    opts.setFromParts(sign, p.integer, p.decimal);
    return sign;
  }

  function onDecimalKeydown(e: KeyboardEvent): void {
    const el = e.target as HTMLInputElement;
    if (e.key === "ArrowLeft" && el.selectionStart === 0) {
      e.preventDefault();
      void focusInteger(true);
      return;
    }
    if (e.key === "Backspace" && el.selectionStart === 0 && el.selectionEnd === 0) {
      e.preventDefault();
      void focusInteger(true);
      return;
    }
    if (/^[0-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (opts.readonly?.()) return;
      const start = el.selectionStart ?? 0;
      const end = el.selectionEnd ?? 0;
      const current = el.value;
      const cap = opts.scale();
      if (start === end && start >= cap) return;
      let next: string;
      let newCursor: number;
      if (start !== end) {
        next = current.slice(0, start) + e.key + current.slice(end);
        newCursor = start + 1;
      } else if (start < current.length) {
        next = current.slice(0, start) + e.key + current.slice(start + 1);
        newCursor = start + 1;
      } else {
        next = current + e.key;
        newCursor = next.length;
      }
      if (next.length > cap) next = next.slice(0, cap);
      decimalDirty.value = true;
      decimalEdit.value = next;
      commitDecimalHalf(next);
      void nextTick().then(() => {
        try {
          el.setSelectionRange(newCursor, newCursor);
        } catch {
          /* swallow */
        }
      });
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      // The sign is that of the whole number, whichever half it is typed into.
      if (isMinus(e.key) && !opts.readonly?.()) changeSign();
      return;
    }
  }

  function onIntegerInput(e: Event): void {
    if (opts.readonly?.() || readsAfterComposition(e, onIntegerInput)) return;
    const el = e.target as HTMLInputElement;
    if (opts.scale() === 0) {
      onWholeInput(el, (e as InputEvent).data);
      return;
    }
    const formatted = hasSeparator(el.value, opts.decimalSeparator());
    const typed = readTypedNumber(el, (e as InputEvent).data, format());
    if (!typed) {
      // no number: the text goes back to the value
      writeText(el, integerDisplay.value);
      return;
    }
    if (typed.decimal !== undefined) {
      splitAtSeparator(el, typed, typed.decimal);
      return;
    }
    if (formatted) {
      // `1,234` inserted at once is the whole number, not its integer half
      commitNumber(typed);
      writeText(el, integerDisplay.value);
      return;
    }
    const text = typedText(typed, opts.decimalSeparator());
    writeText(el, text);
    integerCleared.value = typed.integer === "";
    commitIntegerHalf(typed);
    const signLost = typed.sign === "-" && !/[1-9]/.test(typed.integer);
    integerDraft.value = signLost ? { text, typed } : null;
  }

  /** Without a decimal half the integer input holds the whole number: read as a pasted text. */
  function onWholeInput(el: HTMLInputElement, data: string | null | undefined): void {
    const text = readTypedText(el, data, format());
    writeText(el, text);
    const typed = readNumberText(text, format());
    if (typed) commitIntegerHalf(typed);
    // no number (yet): the value stays
    integerDraft.value = {
      text,
      typed: typed ?? { ...splitDecimalString(opts.rawValue()), decimal: undefined },
    };
  }

  /** A separator in the integer half: what follows it are the decimals, and focus goes there. */
  function splitAtSeparator(el: HTMLInputElement, typed: TypedNumber, decimal: string): void {
    const { sign, integer } = typed;
    if (decimal !== "") {
      commitNumber(typed);
    } else {
      // Only a separator: on to the decimals, which stay. Typed over the whole integer (its
      // text is selected on focus) it keeps that too.
      const shown = integerDisplay.value;
      if (integer !== "" && `${sign}${integer}` !== shown) {
        integerCleared.value = false;
        integerDraft.value = null;
        commitIntegerHalf(typed);
      }
      void focusDecimal();
    }
    writeText(el, integerDisplay.value);
  }

  function onDecimalInput(e: Event): void {
    if (opts.readonly?.() || readsAfterComposition(e, onDecimalInput)) return;
    const el = e.target as HTMLInputElement;
    const { data } = e as InputEvent;
    const text = el.value;
    if (data?.length === 1) {
      const caret = el.selectionStart ?? text.length;
      if (!/\d/.test(data) || caret > opts.scale()) {
        // not a digit, or one past the last decimal: as if not typed
        writeText(el, decimalDisplay.value);
        if (isMinus(data)) {
          changeSign();
          // Typed over all of them, the next digit replaces them.
          if (text === data) el.select();
        }
        return;
      }
      // typed between digits (not over a selection), it overwrites the next one
      const over = text.length > decimalDisplay.value.length ? 1 : 0;
      writeDecimals(el, text.slice(0, caret) + text.slice(caret + over), caret);
      return;
    }
    if (!commitWholeNumber(data ?? text)) writeDecimals(el, text);
    else writeText(el, decimalDisplay.value);
  }

  /** The decimal half holds only digits: a text with a separator or a sign is a whole number. */
  function commitWholeNumber(text: string): boolean {
    const decimal = opts.decimalSeparator();
    if (!/[-\u2212]/.test(text) && !hasSeparator(text, decimal)) return false;
    const typed = readNumberText(text, format());
    if (typed && typed.integer + (typed.decimal ?? "") !== "") commitNumber(typed);
    return true;
  }

  function writeDecimals(el: HTMLInputElement, text: string, caret?: number): void {
    decimalDirty.value = true;
    const cleaned = digitsOnly(text).slice(0, opts.scale());
    writeText(el, cleaned, caret);
    decimalEdit.value = cleaned;
    commitDecimalHalf(cleaned);
  }

  function onIntegerPaste(e: ClipboardEvent): void {
    const text = e.clipboardData?.getData("text") ?? "";
    // No separator — let the browser paste; `onIntegerInput` reads it.
    if (opts.readonly?.() || !hasSeparator(text, opts.decimalSeparator())) return;
    e.preventDefault();
    const typed = readNumberText(text, format());
    if (typed) commitNumber(typed);
  }

  function onDecimalPaste(e: ClipboardEvent): void {
    const text = e.clipboardData?.getData("text") ?? "";
    if (!text || opts.readonly?.()) return;
    e.preventDefault();
    if (!commitWholeNumber(text)) writeDecimals(e.target as HTMLInputElement, text);
  }

  return {
    integerInput,
    decimalInput,
    integerDisplay,
    decimalDisplay,
    focusActive,
    onIntegerFocus,
    onDecimalFocus,
    onBlurAll,
    onIntegerInput,
    onIntegerKeydown,
    onIntegerPaste,
    onDecimalInput,
    onDecimalKeydown,
    onDecimalPaste,
  };
}
