/**
 * Reading what was typed into a number text input — the one rule of the decimal and the
 * adorned number inputs: the `input` event is the truth (a soft keyboard sends no usable
 * `keydown`), and no character is dropped where that would change the number's magnitude.
 */

/** How the input's locale and field write a number. */
export interface NumberFormat {
  decimal: string;
  /** The sign that groups digits, or several of them. Left out: the other one of `.` and `,`. */
  group?: string;
  /** The field's own prefix and suffix (`$`, `kg`, `%`): a pasted text may carry them. */
  prefix?: string;
  suffix?: string;
}

/** A number as typed: ungrouped digits; `decimal` is `undefined` while no separator is typed. */
export interface TypedNumber {
  sign: "" | "-";
  integer: string;
  decimal: string | undefined;
}

/**
 * The integer half of two inputs: what an `input` event left in `el`; `null` when it is not a
 * number (`"1.2.3"`, `"12-34"`).
 *
 * - One typed character: `.`, `,` and the locale's own separator all start the decimals —
 *   phone keypads offer one of them, whatever the app's locale; a minus flips the sign
 *   wherever it is typed; anything else but a digit is left out.
 * - Several at once (a paste, autofill, a predicted word): read as a whole text
 *   ({@link readNumberText}).
 */
export function readTypedNumber(
  el: HTMLInputElement,
  data: string | null | undefined,
  format: NumberFormat,
): TypedNumber | null {
  const text = el.value;
  const caret = el.selectionStart ?? text.length;
  if (data?.length !== 1 || text[caret - 1] !== data) return readNumberText(text, format);
  const { decimal } = format;
  let before = text.slice(0, caret - 1);
  let after = text.slice(caret);
  let negative = (before + after).includes("-");
  before = before.replace("-", "");
  after = after.replace("-", "");
  if (isMinus(data)) negative = !negative;
  else if (/\d/.test(data)) before += data;
  else if (isSeparator(data, decimal) && !(before + after).includes(decimal)) before += decimal;
  const at = (before + after).indexOf(decimal);
  const body = before + after;
  return {
    sign: negative ? "-" : "",
    integer: at === -1 ? body : body.slice(0, at),
    decimal: at === -1 ? undefined : body.slice(at + decimal.length),
  };
}

/**
 * An input that holds the whole number: the text an `input` event left in `el`, as typed — it
 * is read as a pasted one ({@link readNumberText}), `null` while it is no number yet
 * (`1,234,`). Only a typed minus flips the sign wherever it is typed, and a typed character no
 * number holds is left out.
 */
export function readTypedText(
  el: HTMLInputElement,
  data: string | null | undefined,
  { decimal, group }: NumberFormat,
): string {
  const text = el.value;
  const caret = el.selectionStart ?? text.length;
  if (data?.length !== 1 || text[caret - 1] !== data) return text;
  const rest = text.slice(0, caret - 1) + text.slice(caret);
  if (isMinus(data)) return /[-\u2212]/.test(rest) ? rest.replace(/[-\u2212]/, "") : `-${rest}`;
  const known =
    /\d/.test(data) ||
    isSeparator(data, decimal) ||
    !!group?.includes(data) ||
    (IGNORED_RE.test(data) && IGNORED_RE.test(group ?? ""));
  return known ? text : rest;
}

export function isMinus(char: string): boolean {
  return char === "-" || char === "\u2212";
}

function isSeparator(char: string, decimal: string): boolean {
  return char === "." || char === "," || char === decimal;
}

/** Spaces and apostrophes group digits, bidi marks surround them: neither changes the number. */
const IGNORED_RE = /[\s'\u2019\u200e\u200f\u061c]/;
const ALL_IGNORED_RE = new RegExp(IGNORED_RE, "g");

/**
 * A whole number text, formatted or not: `1,234.56`, `1.234,56`, `€ 13,75`, with the field's
 * own prefix and suffix. The last of two
 * separators is the decimal one. A single one is, too, unless it is the locale's grouping
 * separator in a grouping position (`1,234` in en-US). `null` when it reads as no number.
 */
export function readNumberText(raw: string, format: NumberFormat): TypedNumber | null {
  const { decimal, group = decimal === "," ? "." : "," } = format;
  const bare = (s = "") => s.replace(ALL_IGNORED_RE, "");
  const text = withoutAffixes(
    bare(raw).replace("\u2212", "-"),
    bare(format.prefix),
    bare(format.suffix),
  )
    // a currency next to the number; any other word may scale it (`5k`) and is refused
    .replace(/^([+-]?)(?:\p{Sc}|[A-Z]{3})(?=[\d+-])/u, "$1")
    .replace(/(\d)(?:\p{Sc}|[A-Z]{3})$/u, "$1");
  const [, sign, body] = /^([+-]?)([^+-]*)$/.exec(text) ?? [];
  if (body === undefined || (text === "" && raw.trim() !== "")) return null;
  const marks = body.match(/\D/g) ?? [];
  if (marks.some((c) => !isSeparator(c, decimal) && !group.includes(c))) return null;
  const result = (integer: string, fraction?: string): TypedNumber => ({
    sign: sign === "-" ? "-" : "",
    integer,
    decimal: fraction,
  });
  if (marks.length === 0) return result(body);

  const last = marks.at(-1)!;
  const grouped = (digits: string, by: string): string | null => {
    const parts = digits.split(by);
    const valid = parts.every((p, i) =>
      i === 0
        ? /^\d{1,3}$/.test(p)
        : i === parts.length - 1
          ? /^\d{3}$/.test(p)
          : /^\d{2,3}$/.test(p),
    );
    return valid ? parts.join("") : null;
  };
  if (marks.every((c) => c === last)) {
    const digits =
      marks.length > 1 || (group.includes(last) && last !== decimal) ? grouped(body, last) : null;
    if (digits !== null) return result(digits);
    if (marks.length > 1) return null;
  }
  const at = body.lastIndexOf(last);
  let integer: string | null = body.slice(0, at);
  if (marks.length > 1) integer = integer.includes(last) ? null : grouped(integer, marks[0]!);
  return integer === null ? null : result(integer, body.slice(at + 1));
}

/** `text` without the field's own `prefix` (before or after the sign) and `suffix`. */
function withoutAffixes(text: string, prefix: string, suffix: string): string {
  if (suffix && text.endsWith(suffix)) text = text.slice(0, -suffix.length);
  const at = /^[+-]/.test(text) ? 1 : 0;
  if (!prefix || !text.startsWith(prefix, at)) return text;
  return text.slice(0, at) + text.slice(at + prefix.length);
}

/** Whether a text holds a separator, so it is more than an integer. */
export function hasSeparator(text: string, decimal: string): boolean {
  return [...text].some((c) => isSeparator(c, decimal));
}

/** The number as the input shows it while it is typed. */
export function typedText(typed: TypedNumber, decimalSeparator: string): string {
  const { sign, integer, decimal } = typed;
  return `${sign}${integer}${decimal === undefined ? "" : decimalSeparator + decimal}`;
}

/** Writes `text` into the input, the caret at `at` — else before the characters it was before. */
export function writeText(el: HTMLInputElement, text: string, at?: number): void {
  if (el.value === text) return;
  at ??= Math.max(0, text.length - (el.value.length - (el.selectionStart ?? el.value.length)));
  el.value = text;
  // Safari focuses an input whose selection is set.
  if (el.ownerDocument.activeElement !== el) return;
  el.setSelectionRange(at, at);
}

/**
 * Selects a numeric input's text as it gets focus, so the next key replaces the value: typing `5`
 * into `1` would give `15` or `51`, by where the caret landed. At once: a render of the same
 * text keeps the selection. The first click into the input leaves the text selected too, unless a key,
 * a change or a drag over a part of the text came before it; the clicks after it place the caret.
 *
 * Focus that a mouse press brings selects at the release: in a text that is selected already,
 * Chromium on Windows and Linux takes the press for the start of a drag and drop, so no part of
 * it could be selected.
 */
export function selectAll(target: EventTarget | null | undefined): void {
  const el = target as HTMLInputElement | null;
  if (typeof el?.select !== "function") return;
  // Not even what was selected when the focus left; a native number input has no other way.
  if (isMousePress(el)) el.ownerDocument.getSelection()?.removeAllRanges();
  else el.select();
  // One function for all inputs: adding it again, at the next focus, adds nothing.
  for (const type of FIRST_CLICK_EVENTS) el.addEventListener(type, onFirstClick);
}

/**
 * Whether a mouse press on `el` brings the focus now. Only Chromium tells; the focus of a finger's
 * tap has to select at once, or the second tap would keep the text selected.
 */
function isMousePress(el: HTMLInputElement): boolean {
  // Not from the handler's argument, which React replaces with an event of its own.
  const focus = window.event as
    | { sourceCapabilities?: { firesTouchEvents: boolean } | null }
    | undefined;
  return focus?.sourceCapabilities?.firesTouchEvents === false && el.matches(":active");
}

/**
 * For the `focus` event of an input whose value is replaced more often than edited, such as a
 * number: its whole text gets selected, and the first click into it leaves it selected. Any key,
 * a drag over a part of the text or the next click places the cursor as usual.
 */
export function selectOnFocus(event: { readonly target: EventTarget | null }): void {
  selectAll(event.target);
}

const FIRST_CLICK_EVENTS = [
  "mousedown",
  "mouseup",
  "contextmenu",
  "keydown",
  "input",
  "blur",
] as const;

function onFirstClick(e: Event): void {
  const el = e.currentTarget as HTMLInputElement;
  const selected = selectedLength(el);
  const isPart = selected > 0 && selected < el.value.length;
  if (/^(mouse|contextmenu)/.test(e.type) && !isPart) {
    if (e.type === "mousedown") return;
    // Not set again while it is whole: Chromium would keep it at the second tap of a finger too.
    if (selected === 0) el.select();
    // The other buttons paste over the text or open its menu; the first click is still to come.
    if (e.type === "contextmenu" || (e as MouseEvent).button !== 0) return;
    // The browser drops the selection a click was made into, after `mouseup` and `click`.
    e.preventDefault();
  }
  for (const type of FIRST_CLICK_EVENTS) el.removeEventListener(type, onFirstClick);
}

function selectedLength(el: HTMLInputElement): number {
  const { selectionStart: start, selectionEnd: end } = el;
  if (start !== null && end !== null) return end - start;
  // A native number input tells no positions, but its selected text is the document's (not in
  // Firefox, where it reads as none).
  return el.ownerDocument.getSelection()?.toString().length ?? 0;
}

const composing = new WeakSet<EventTarget>();

/**
 * While an input method composes, its text is not final and rewriting the input would break
 * it: `true`, and `read` runs once when the composition ends.
 */
export function readsAfterComposition(e: Event, read: (e: Event) => void): boolean {
  if (!(e as InputEvent).isComposing) return false;
  const el = e.target!;
  if (!composing.has(el)) {
    composing.add(el);
    el.addEventListener(
      "compositionend",
      (end) => {
        composing.delete(el);
        read(end);
      },
      { once: true },
    );
  }
  return true;
}
