import { computed, ref, shallowRef, type ComputedRef, type Unit } from "../reactivity";
import { getUiTexts, type ColumnDef, type UiT } from "@atscript/ui";
import {
  arraysEqual,
  columnFilterKind,
  isFilled,
  isTypedForm,
  parseColumnFilterInput,
  pickedValues,
  readFilterValue,
  splitFilterValues,
  type FilterCondition,
} from "@atscript/ui-table";
import { createWatcher } from "../units";
import type { ReactiveTableState } from "./types";

type FilterValue = FilterCondition["value"][number];

/** Values one filter takes. */
const MAX_VALUES = 5_000;
/** Codes looked up in a dictionary; more are taken as they are. */
const MAX_LOOKUP = 500;
/** Of what does not fit, a message names the first ones. */
const NAMED = 3;
const NAMED_LENGTH = 30;

/** What a pasted text holds for a column. */
interface PastedValues {
  values: FilterValue[];
  /** Parts that are no value of the column. */
  rest: string[];
  /** Codes its dictionary does not have. */
  unknown: string[];
  duplicates: number;
  /** The dictionary could not be asked. */
  unchecked: boolean;
}

/**
 * Reads a text as values of a column: `undefined` when it is one value or none, as
 * {@link splitFilterValues} (`one`: also a single value). Codes of a dictionary are looked up first.
 */
function readPasted(
  text: string,
  given: ColumnDef,
  state: ReactiveTableState,
  one = false,
): PastedValues | undefined | Promise<PastedValues | undefined> {
  const column = state.valuePickers.boundColumn(given);
  const { locale } = state.textOptions.value;
  function split(of: ColumnDef) {
    const found = splitFilterValues(text, of, locale);
    if (found || !one || isTypedForm(text.trim())) return found;
    const value = readFilterValue(text, of, locale);
    return value === undefined ? undefined : { values: [value], rest: [], duplicates: 0 };
  }
  const read = (of: ColumnDef, unchecked = false) => {
    const found = split(of);
    return found && { ...found, unknown: [], unchecked };
  };
  const info = column.valueHelpInfo;
  if (columnFilterKind(column) !== "ref" && !info) return read(column);

  // Without the dictionary nobody knows whether a text with spaces is one key: as in a text column.
  const isOpen = !column.valueKind || column.valueKind === "string";
  const unlisted: ColumnDef =
    isOpen && !column.format ? { ...column, type: "text", valueHelpInfo: undefined } : column;
  if (!info || state.valuePickers.mode(given) !== "dictionary") return read(unlisted, true);
  const found = read(column);
  if (!found || found.values.length === 0) return found;
  if (found.values.length > MAX_LOOKUP) return { ...found, unchecked: true };
  return state.valuePickers.knownCodes(info, found.values).then(
    (known) => {
      const isKnown = (value: FilterValue) => known.has(String(value));
      const values = found.values.filter(isKnown);
      // No code at all: words to search for, unless they were cells.
      if (values.length === 0 && !/[\n\t]/.test(text.trim())) return undefined;
      const unknown = found.values.filter((value) => !isKnown(value)).map(String);
      return { ...found, values, unknown };
    },
    (error) => {
      state.valuePickers.decline(info, error);
      return read(unlisted, true);
    },
  );
}

const textsOf =
  (state: ReactiveTableState): UiT =>
  (code, params) =>
    (state.textOptions.value.t ?? getUiTexts().t)(code, params);

const equals = (type: "eq" | "ne") => (value: FilterValue) =>
  ({ type, value: [value] }) as FilterCondition;

const firstOf = (parts: readonly string[]): string => {
  const named = parts
    .slice(0, NAMED)
    .map((part) => (part.length > NAMED_LENGTH ? `${part.slice(0, NAMED_LENGTH)}…` : part));
  return (parts.length > NAMED ? [...named, "…"] : named).join(", ");
};

/** What a paste did so far: a correction of what did not fit goes on with it. */
interface PasteCount extends Omit<PastedValues, "values"> {
  added: number;
}

function wordsOf(count: PasteCount, t: UiT): string {
  const { added, duplicates, rest, unknown, unchecked } = count;
  const say = (code: string, of: number, params?: Record<string, unknown>) =>
    of === 0 ? "" : t(of === 1 ? `${code}_ONE` : code, { count: of, ...params });
  return [
    say("UI_FILTER_PASTE_ADDED", added),
    say("UI_FILTER_PASTE_KNOWN", duplicates),
    say("UI_FILTER_PASTE_REST", rest.length, { values: firstOf(rest) }),
    say("UI_FILTER_PASTE_UNKNOWN", unknown.length, { values: firstOf(unknown) }),
    unchecked && added > 0 ? t("UI_FILTER_PASTE_UNCHECKED") : "",
  ]
    .filter(Boolean)
    .join(". ");
}

/** Values pasted into a filter that has `own` conditions, or why they do not go there. */
function addPasted(
  pasted: PastedValues,
  own: readonly FilterCondition[],
  type: "eq" | "ne",
  column: ColumnDef,
  state: ReactiveTableState,
  t: UiT,
  /** The conditions of the whole filter, with those of `own` and the new ones. */
  whole: (next: FilterCondition[]) => FilterCondition[] = (next) => next,
): { next: FilterCondition[]; count: PasteCount } | { refused: string } {
  const filled = own.filter(isFilled);
  const given = filled.filter((c) => c.type === type);
  const known = new Set(
    pickedValues(
      state.valuePickers.boundColumn(column),
      given.map((c) => ({ ...c, type: "eq" as const })),
    ),
  );
  const fresh = pasted.values.filter((value) => !known.has(value));
  const count = pasted.values.length;
  if (given.length + fresh.length > MAX_VALUES) {
    return { refused: t("UI_FILTER_PASTE_TOO_MANY", { count, max: MAX_VALUES }) };
  }
  const next = fresh.length > 0 ? [...filled, ...fresh.map(equals(type))] : filled;
  if (fresh.length > 0 && !state.fitsRequest(column.path, whole(next))) {
    return {
      refused: t(count === 1 ? "UI_FILTER_PASTE_TOO_LONG_ONE" : "UI_FILTER_PASTE_TOO_LONG", {
        count,
      }),
    };
  }
  const duplicates = pasted.duplicates + count - fresh.length;
  return { next, count: { ...pasted, duplicates, added: fresh.length } };
}

/** Pasted parts in the one line of an input: read again, they split at the same places. */
const inOneLine = (parts: readonly string[]): string => parts.join("; ");

const partsOf = (pasted: PastedValues): string[] => [...pasted.rest, ...pasted.unknown];

/** What the last paste into a filter field did. */
export interface FilterPasteResult {
  /** It in words, for an element with `role="status"`: "24 values added. 1 does not fit: abc". */
  message: string;
  /** The new values of the filter. */
  added: number;
  /** What is no value of the column: it stands in the input, to be corrected. */
  rest: string[];
  /** The values were too many, or too long for a request: all of them stand in the input. */
  refused: boolean;
  /** `undoPaste` takes the values away again. */
  canUndo: boolean;
  /** `pasteAsOne` filters by the text as it was. */
  canUseAsOne: boolean;
}

export interface FilterPasteOptions {
  column: () => ColumnDef;
  conditions: () => FilterCondition[];
  setConditions: (next: FilterCondition[]) => void;
  /** The typed text. */
  search: () => string;
  setSearch: (text: string) => void;
  /** There is a message: the dropdown would cover it. */
  onSaid: () => void;
}

/** The pasting of {@link FilterField}. */
export interface FilterPaste extends Unit {
  paste: (text: string) => boolean;
  /** What the last paste did, until the filter or the text is changed. */
  pasteResult: ComputedRef<FilterPasteResult | undefined>;
  /** Takes the pasted values away again; `false`: there are none. */
  undoPaste: () => boolean;
  /** Filters by the pasted text as one value; `false`: it cannot be one. */
  pasteAsOne: () => boolean;
  /** For the `keydown` of the input: Ctrl+Z right after a paste undoes it. `true`: it was that. */
  onPasteKey: (
    event: Pick<
      KeyboardEvent,
      "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey" | "preventDefault"
    >,
  ) => boolean;
  /** The user typed `text`. */
  typed: (text: string) => void;
  /** Something of the last paste stands in the input, to be corrected. */
  isCorrecting: () => boolean;
  /** The codes are being looked up. */
  isAsking: () => boolean;
  /** Adds the values of the typed text: a list, or what a paste has left there. */
  commitList: () => boolean;
}

interface PasteSession {
  /** As it was before the paste. */
  before: FilterCondition[];
  search: string;
  /** What `pasteAsOne` filters by. */
  asOne: FilterCondition | undefined;
  count: PasteCount;
  refused?: string;
  /** The conditions as the paste left them: any other ones end the message. */
  written: FilterCondition[];
}

const sameConditions = (a: readonly FilterCondition[], b: readonly FilterCondition[]) =>
  a.length === b.length &&
  a.every((c, i) => c === b[i] || (c.type === b[i]!.type && arraysEqual(c.value, b[i]!.value)));

export function createFilterPaste(
  opts: FilterPasteOptions,
  state: ReactiveTableState,
): FilterPaste {
  const t = textsOf(state);
  const session = shallowRef<PasteSession>();
  const isAsking = ref(false);
  /** Ctrl+Z is the undo of the input again once something is typed. */
  let isFresh = false;
  let reads = 0;

  function end() {
    reads++;
    isAsking.value = false;
    session.value = undefined;
  }

  /** The filter with the text as one value, where that is another reading of it. */
  function oneValue(text: string): FilterCondition | undefined {
    const whole = text.trim();
    if (/[\n\t]/.test(whole)) return undefined;
    const column = state.valuePickers.boundColumn(opts.column());
    const parsed = parseColumnFilterInput(whole, column);
    if (parsed || /\s/.test(whole)) return parsed;
    const value = readFilterValue(whole, column, state.textOptions.value.locale);
    return value === undefined ? undefined : equals("eq")(value);
  }

  function apply(pasted: PastedValues, text: string, shown: string, corrected?: PasteSession) {
    const start = corrected ?? {
      before: opts.conditions(),
      search: shown,
      asOne: pasted.values.length > 1 ? oneValue(text) : undefined,
    };
    const done = addPasted(pasted, opts.conditions(), "eq", opts.column(), state, t);
    isFresh = true;
    if ("refused" in done) {
      const all = [...pasted.values.map(String), ...partsOf(pasted)];
      opts.setSearch(corrected ? text : inOneLine(all));
      const count = corrected?.count ?? { ...pasted, rest: [], unknown: [], added: 0 };
      session.value = { ...start, count, refused: done.refused, written: opts.conditions() };
      opts.onSaid();
      return;
    }
    const { next, count } = done;
    if (count.added > 0) opts.setConditions(next);
    opts.setSearch(inOneLine(partsOf(pasted)));
    if (corrected && !corrected.refused) {
      count.added += corrected.count.added;
      count.duplicates += corrected.count.duplicates;
      count.unchecked ||= corrected.count.unchecked;
    }
    session.value = { ...start, count, refused: undefined, written: next };
    opts.onSaid();
  }

  /** `shown`: the text in the input; `corrected`: the paste it is left from. */
  function read(text: string, shown: string, one: boolean, corrected?: PasteSession): boolean {
    const found = readPasted(text, opts.column(), state, one);
    if (!found) return false;
    if (!(found instanceof Promise)) {
      apply(found, text, shown, corrected);
      return true;
    }
    const line = text.trim().replaceAll(/[\r\n\t]+/g, "; ");
    opts.setSearch(line);
    const mine = ++reads;
    isAsking.value = true;
    void found.then((pasted) => {
      if (mine !== reads) return;
      isAsking.value = false;
      if (pasted) apply(pasted, text, shown, corrected);
      else session.value = undefined;
    });
    return true;
  }

  /** The paste that has left something in the input. */
  const correctable = () => {
    const now = session.value;
    const isLeft = now && (now.refused || now.count.rest.length || now.count.unknown.length);
    return isLeft ? now : undefined;
  };

  const watcher = createWatcher(opts.conditions, (now) => {
    if (session.value && !sameConditions(now, session.value.written)) end();
  });

  const canUndo = (now: PasteSession | undefined): now is PasteSession => !!now?.count.added;

  function undoPaste(): boolean {
    const now = session.value;
    if (!canUndo(now)) return false;
    end();
    opts.setConditions(now.before);
    opts.setSearch(now.search);
    return true;
  }

  return {
    paste(text) {
      end();
      return read(text, opts.search(), false);
    },
    pasteResult: computed(() => {
      if (isAsking.value) {
        const message = t("UI_FILTER_PASTE_CHECKING");
        const none = { added: 0, rest: [], refused: false, canUndo: false, canUseAsOne: false };
        return { message, ...none };
      }
      const now = session.value;
      if (!now) return undefined;
      return {
        message: now.refused ?? wordsOf(now.count, t),
        added: now.count.added,
        rest: [...now.count.rest, ...now.count.unknown],
        refused: !!now.refused,
        canUndo: canUndo(now),
        canUseAsOne: canUndo(now) && !!now.asOne,
      };
    }),
    undoPaste,
    pasteAsOne() {
      const now = session.value;
      if (!canUndo(now) || !now.asOne) return false;
      end();
      opts.setConditions([...now.before.filter(isFilled), now.asOne]);
      opts.setSearch(now.search);
      return true;
    },
    onPasteKey(event) {
      const isUndo = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey;
      if (!isUndo || event.key.toLowerCase() !== "z" || !isFresh || !undoPaste()) return false;
      event.preventDefault();
      return true;
    },
    typed(text) {
      isFresh = false;
      if (isAsking.value || text === "" || !correctable()) end();
    },
    isCorrecting: () => !!correctable(),
    isAsking: () => isAsking.value,
    commitList() {
      const from = correctable();
      return read(opts.search(), "", !!from, from);
    },
    start: () => watcher.start(),
  };
}

/** Pasting into a part of a dialog that keeps what it changes until "Apply". */
export interface DraftPaste {
  /** What the last paste did, in words. */
  pasteNote: ComputedRef<string | undefined>;
  /** Adds the values of `text` to those of `own`; `false` when it is one value. */
  paste: (
    text: string,
    target: {
      type: "eq" | "ne";
      own: () => readonly FilterCondition[];
      whole?: (next: FilterCondition[]) => FilterCondition[];
      write: (next: FilterCondition[]) => void;
      /** The dictionary has none of them: it is one text after all. */
      one: (text: string) => void;
    },
  ) => boolean;
  forget: () => void;
}

export function createDraftPaste(
  column: () => ColumnDef | undefined,
  state: ReactiveTableState,
): DraftPaste {
  const t = textsOf(state);
  const note = ref<string>();
  let reads = 0;
  return {
    pasteNote: computed(() => note.value),
    paste(text, { type, own, whole, write, one }) {
      const of = column();
      const found = of && readPasted(text, of, state);
      if (!of || !found) return false;
      const mine = ++reads;
      const add = (pasted: PastedValues | undefined) => {
        if (mine !== reads) return;
        note.value = undefined;
        if (!pasted) {
          one(text.trim());
          return;
        }
        const done = addPasted(pasted, own(), type, of, state, t, whole);
        if ("refused" in done) {
          note.value = done.refused;
          return;
        }
        if (done.count.added > 0) write(done.next);
        note.value = wordsOf(done.count, t);
      };
      if (found instanceof Promise) {
        note.value = t("UI_FILTER_PASTE_CHECKING");
        void found.then(add);
      } else add(found);
      return true;
    },
    forget() {
      reads++;
      note.value = undefined;
    },
  };
}
