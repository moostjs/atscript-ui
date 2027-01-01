import { computed, ref, type ComputedRef, type Ref, type Unit } from "../reactivity";
import { matchingOptions, type ColumnDef } from "@atscript/ui";
import {
  arraysEqual,
  columnFilter,
  debounce,
  isFilled,
  isSimpleEq,
  parseColumnFilterInput,
  pickedConditions,
  pickedValues,
  type FilterCondition,
} from "@atscript/ui-table";
import { createWatcher, startUnits } from "../units";
import { createConditionFormat } from "./condition-format";
import { createFilterPaste, type FilterPaste } from "./filter-paste";
import { createDistinctPicker, optionRows, valueColumn } from "./distinct-picker";
import type { TableEnv } from "./table-state";
import type { ReactiveTableState } from "./types";
import { createValueHelpTable } from "./value-help-table";

type Row = Record<string, unknown>;

/** Values a dropdown shows; the dialog has the rest. */
const SHOWN = 10;
/** Chips of single values; more values are one chip. */
const VALUE_CHIPS = 10;
const SEARCH_DEBOUNCE_MS = 500;

/**
 * A press in the field beside its chips is one on its input. For the click of the element that
 * holds the row of chips and the input.
 */
export function focusBesideChips(event: Pick<Event, "target" | "currentTarget">): void {
  const field = event.currentTarget as HTMLElement;
  const target = event.target as Node;
  if (target === field || target.parentNode === field) field.querySelector("input")?.focus();
}

/** One condition of the filter, as a chip; more than 10 values are one chip ("200 values"). */
export interface FilterChip {
  key: string;
  label: string;
  /** The first one, for several values. */
  condition: FilterCondition;
  /** How many values the chip stands for, when these are several. */
  count?: number;
}

/**
 * The filter input of one column: a chip per condition, typed text that becomes a condition, and
 * a dropdown to pick values from when the column has a picker (`state.valuePickers.mode`). It
 * writes `state.filters` only; the table queries by itself.
 *
 * The picker is the one at the creation: make a new field when `state.valuePickers.mode` or the
 * UI locale changes.
 */
export interface FilterField
  extends Unit, Pick<FilterPaste, "pasteResult" | "undoPaste" | "pasteAsOne" | "onPasteKey"> {
  /** Whether there is a dropdown. */
  hasPicker: boolean;
  /** The typed text is searched for by the server, not in the rows at hand. */
  serverSearch: boolean;
  chips: ComputedRef<FilterChip[]>;
  /** The typed text; set it with `setSearch`. A pick empties it, and the dropdown stays as it is. */
  search: Ref<string>;
  setSearch: (text: string) => void;
  /** Whether `rows` are not those of the typed text yet: it waits to be searched for, or is. */
  pending: ComputedRef<boolean>;
  /**
   * Adds the typed text as a condition (`!=Active`, `<empty>`, `>5`), or each value of a list that
   * is no condition (`1, 2, 3` in a number column); `false` when it is neither.
   */
  commitTyped: () => boolean;
  /**
   * Adds each value of a pasted text (cells of a spreadsheet, a list) as an "equals", in place of
   * the text in the input; what does not fit is left there. `false`: it is one value, for the
   * browser to paste. For the `paste` event of the input:
   * `if (paste(event.clipboardData.getData("text"))) event.preventDefault()`.
   */
  paste: (text: string) => boolean;
  /** Why a link to the page lacks this filter: it is too long. */
  linkNote: ComputedRef<string | undefined>;
  /**
   * What to do before the column takes a value, else `undefined`: amounts stored in the smallest
   * unit need one currency (`@db.amount.minor.ref`). For the placeholder of the input.
   */
  hint: ComputedRef<string | undefined>;
  /** The column takes no condition now, as {@link hint} says. */
  locked: ComputedRef<boolean>;
  removeChip: (chip: FilterChip) => void;
  /** Backspace in the empty input takes the last chip; with Ctrl or Cmd (`all`) every chip. */
  removeLast: (all?: boolean) => void;
  clear: () => void;
  openDialog: () => void;

  // ── The dropdown ──
  /** Its first opening asks for the values. */
  open: Ref<boolean>;
  /** Opens it; a dictionary the user may not read gives way to typed conditions. */
  openPicker: () => void;
  /** The picked values. */
  selected: Ref<unknown[]>;
  columns: ComputedRef<ColumnDef[]>;
  rows: ComputedRef<Row[]>;
  /** The value a row stands for. */
  rowValueFn: (row: Row) => unknown;
  /** Those of `rows` that match the typed text, unless the server searches. */
  matching: (rows: Row[]) => Row[];
  /** The dropdown is open and nothing matches. */
  noMatches: ComputedRef<boolean>;
  loadingMetadata: ComputedRef<boolean>;
  querying: ComputedRef<boolean>;
  queryError: ComputedRef<Error | null>;
  /** Values there are, as far as is known. */
  count: ComputedRef<number>;
  /** The same in words: `100+` when there are more. */
  countLabel: ComputedRef<string>;
  /** "See All (1,082)": the button to all of them. */
  seeAllText: ComputedRef<string>;
}

// One array: a new one at each read would look like a change of the filter.
const NO_CONDITIONS: FilterCondition[] = [];

export function createFilterField(
  column: () => ColumnDef,
  state: ReactiveTableState,
  env: TableEnv,
): FilterField {
  const { t } = env.texts;
  const format = createConditionFormat(state);
  const pickerColumn = () => state.valuePickers.boundColumn(column());
  const conditions = () => state.filters.value[column().path] ?? NO_CONDITIONS;
  const setConditions = (next: FilterCondition[]) => state.setFieldFilter(column().path, next);

  const mode = state.valuePickers.mode(column());
  const info = mode === "dictionary" ? pickerColumn().valueHelpInfo : undefined;
  const dictionary = info && createValueHelpTable(info, { limit: SHOWN }, { ...env, host: state });
  const distinct = mode === "distinct" ? createDistinctPicker(column(), state) : undefined;
  const options = mode === "options" ? computed(() => optionRows(pickerColumn())) : undefined;
  const serverSearch = !!info || !!distinct;

  const spec = computed(() => columnFilter(pickerColumn()));
  const hint = computed(() => (spec.value.locked ? t("UI_FILTER_ONE_CURRENCY") : undefined));

  // ── Chips and picked values ───────────────────────────────
  const chips = computed<FilterChip[]>(() => {
    const filled = conditions().filter(isFilled);
    const count = filled.filter(isSimpleEq).length;
    const joins = count > VALUE_CHIPS;
    const out: FilterChip[] = [];
    let isJoined = false;
    for (const [i, condition] of filled.entries()) {
      if (joins && isSimpleEq(condition)) {
        if (isJoined) continue;
        isJoined = true;
        out.push({
          key: "values",
          label: t("UI_FILTER_VALUES_COUNT", { count }),
          condition,
          count,
        });
        continue;
      }
      out.push({
        key: `${condition.type}:${i}:${String(condition.value[0] ?? "")}`,
        label: format.formatCondition(column(), condition),
        condition,
      });
    }
    return out;
  });

  // As the picker's typed values: an old `"true"` shows picked.
  const picked = (from: FilterCondition[]) => pickedValues(pickerColumn(), from);
  const selected = ref<unknown[]>(mode ? picked(conditions()) : []);

  const open = ref(false);
  const search = ref("");
  /** The text a pick has taken out of the input: the dropdown goes on listing its matches. */
  const picking = ref("");
  const listedFor = () => search.value || picking.value;
  /** The text the server's rows are for. */
  const answeredText = ref("");
  let searches = 0;
  async function ask(text: string) {
    const mine = ++searches;
    await (distinct ?? dictionary)?.search(text);
    if (mine === searches) answeredText.value = text;
  }
  const searchServer = debounce(() => void ask(listedFor()), SEARCH_DEBOUNCE_MS);
  function writeSearch(text: string) {
    search.value = text;
    picking.value = "";
    if (serverSearch) searchServer();
  }

  const pasted = createFilterPaste(
    {
      column,
      conditions,
      setConditions,
      search: () => search.value,
      setSearch: writeSearch,
      onSaid: () => (open.value = false),
    },
    state,
  );
  function setSearch(text: string) {
    writeSearch(text);
    pasted.typed(text);
  }

  function matching(from: Row[]): Row[] {
    const text = listedFor();
    if (!options || !text) return from;
    return (from as { __key: string; __label: string }[]).filter(
      ({ __key, __label }) => matchingOptions([__key, __label], text).length > 0,
    );
  }

  const units: Unit[] = [pasted];
  if (dictionary) units.push(dictionary);
  if (mode) {
    units.push(
      createWatcher(selected, (values) => {
        // Not a pick: the filter has changed. A paste leaves in the input what does not fit.
        if (arraysEqual(values, picked(conditions()))) return;
        if (search.value) {
          picking.value = search.value;
          search.value = "";
        }
        const others = conditions().filter((c) => !isSimpleEq(c));
        setConditions([...pickedConditions(values), ...others]);
      }),
      createWatcher(conditions, (next) => {
        const values = picked(next);
        if (!arraysEqual(values, selected.value)) selected.value = values;
      }),
      // Opened again, it lists every value. `sync`: a render sees both at once.
      createWatcher(
        open,
        (isOpen) => {
          if (!isOpen || !picking.value) return;
          picking.value = "";
          if (dictionary) void ask("");
        },
        { flush: "sync" },
      ),
    );
  }
  if (distinct) {
    units.push(
      createWatcher(open, (isOpen) => {
        if (isOpen) void ask(search.value);
      }),
    );
  }
  if (dictionary) {
    let asked = false;
    units.push(
      createWatcher(open, async (isOpen) => {
        if (!isOpen || asked) return;
        asked = true;
        // The columns first, so that one request asks for what the dropdown shows.
        if (await dictionary.open()) dictionary.table.state.query();
      }),
    );
  }

  function removeChip(chip: FilterChip) {
    const isIn = (c: FilterCondition) => (chip.count ? isSimpleEq(c) : c === chip.condition);
    setConditions(conditions().filter((c) => !isIn(c)));
  }

  const inner = dictionary?.table.state;
  const columns = options || distinct ? [valueColumn(false, t)] : [];
  const rows = computed<Row[]>(() => {
    if (inner) return inner.results.value;
    return distinct ? distinct.results.value.slice(0, SHOWN) : (options?.value ?? []);
  });
  const count = computed(() => {
    if (inner) return inner.totalCount.value;
    return (distinct?.results ?? options)?.value.length ?? 0;
  });
  const known = computed(() => {
    if (distinct?.more.value) return `${count.value}+`;
    // One more than is known to be there.
    return inner && !inner.totalCountKnown.value ? `${count.value - 1}+` : count.value;
  });

  return {
    hasPicker: !!mode,
    serverSearch,
    chips,
    search,
    setSearch,
    hint,
    locked: computed(() => spec.value.locked && spec.value.conditions.length === 0),
    pending: computed(() => serverSearch && listedFor() !== answeredText.value),
    paste: (text) => !spec.value.locked && pasted.paste(text),
    pasteResult: pasted.pasteResult,
    undoPaste: pasted.undoPaste,
    pasteAsOne: pasted.pasteAsOne,
    onPasteKey: pasted.onPasteKey,
    linkNote: computed(() => {
      if (!state.urlLeftOut.value.includes(column().path)) return undefined;
      return t(
        state.preset.available.value ? "UI_FILTER_NOT_IN_LINK_SAVE" : "UI_FILTER_NOT_IN_LINK",
      );
    }),
    commitTyped() {
      if (pasted.isAsking() || (pasted.isCorrecting() && pasted.commitList())) return true;
      const parsed = parseColumnFilterInput(search.value, pickerColumn());
      if (!parsed) {
        if (pasted.commitList()) return true;
        // The hint shows again in place of the text.
        if (hint.value) setSearch("");
        return false;
      }
      const filled = conditions().filter(isFilled);
      // A value already picked stays one chip.
      const known = isSimpleEq(parsed) && picked(filled).includes(parsed.value[0]);
      if (!known) setConditions([...filled, parsed]);
      setSearch("");
      return true;
    },
    removeChip,
    removeLast(all) {
      if (search.value !== "" || chips.value.length === 0) return;
      // Bound to an event as it is, the event comes in here: that is no `true`.
      if (all === true) setConditions([]);
      else removeChip(chips.value.at(-1)!);
    },
    clear() {
      state.removeFieldFilter(column().path);
    },
    openDialog() {
      open.value = false;
      state.openFilterDialog(column());
    },
    open,
    openPicker() {
      open.value = true;
      void dictionary?.resolve();
    },
    selected,
    columns: computed(() => dictionary?.columns.value ?? columns),
    rows,
    rowValueFn: (row) => (info ? row[info.targetField] : row.__value),
    matching,
    noMatches: computed(() => {
      if (!open.value) return false;
      if (distinct) {
        return (
          !distinct.querying.value &&
          !distinct.queryError.value &&
          distinct.results.value.length === 0
        );
      }
      return !!options && matching(options.value).length === 0;
    }),
    loadingMetadata: computed(() => inner?.loadingMetadata.value ?? false),
    querying: computed(() => (inner ?? distinct)?.querying.value ?? false),
    queryError: computed(() => (inner ?? distinct)?.queryError.value ?? null),
    count,
    countLabel: computed(() => String(known.value)),
    seeAllText: computed(() => t("UI_FILTER_SEE_ALL", { count: known.value })),
    start() {
      const stop = startUnits(units);
      return () => {
        stop();
        searchServer.cancel();
      };
    },
  };
}
