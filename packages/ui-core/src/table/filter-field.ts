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
import { createDistinctPicker, optionRows, valueColumn } from "./distinct-picker";
import type { TableEnv } from "./table-state";
import type { ReactiveTableState } from "./types";
import { createValueHelpTable } from "./value-help-table";

type Row = Record<string, unknown>;

/** Values a dropdown shows; the dialog has the rest. */
const SHOWN = 10;
const SEARCH_DEBOUNCE_MS = 500;

/** One condition of the filter, as a chip. */
export interface FilterChip {
  key: string;
  label: string;
  condition: FilterCondition;
}

/**
 * The filter input of one column: a chip per condition, typed text that becomes a condition, and
 * a dropdown to pick values from when the column has a picker (`state.valuePickers.mode`). It
 * writes `state.filters` only; the table queries by itself.
 *
 * The picker is the one at the creation: make a new field when `state.valuePickers.mode` or the
 * UI locale changes.
 */
export interface FilterField extends Unit {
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
  /** Adds the typed text as a condition (`!=Active`, `<empty>`, `>5`); `false` when it is none. */
  commitTyped: () => boolean;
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
  const chips = computed<FilterChip[]>(() =>
    conditions()
      .filter(isFilled)
      .map((condition, i) => ({
        key: `${condition.type}:${i}:${String(condition.value[0] ?? "")}`,
        label: format.formatCondition(column(), condition),
        condition,
      })),
  );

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
  function setSearch(text: string) {
    search.value = text;
    picking.value = "";
    if (serverSearch) searchServer();
  }

  function matching(from: Row[]): Row[] {
    const text = listedFor();
    if (!options || !text) return from;
    return (from as { __key: string; __label: string }[]).filter(
      ({ __key, __label }) => matchingOptions([__key, __label], text).length > 0,
    );
  }

  const units: Unit[] = [];
  if (dictionary) units.push(dictionary);
  if (mode) {
    units.push(
      createWatcher(selected, (values) => {
        if (search.value) {
          picking.value = search.value;
          search.value = "";
        }
        if (arraysEqual(values, picked(conditions()))) return;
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

  return {
    hasPicker: !!mode,
    serverSearch,
    chips,
    search,
    setSearch,
    hint,
    locked: computed(() => spec.value.locked && spec.value.conditions.length === 0),
    pending: computed(() => serverSearch && listedFor() !== answeredText.value),
    commitTyped() {
      const parsed = parseColumnFilterInput(search.value, pickerColumn());
      if (!parsed) {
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
    removeChip(chip) {
      setConditions(conditions().filter((c) => c !== chip.condition));
    },
    removeLast(all) {
      if (search.value !== "" || chips.value.length === 0) return;
      // Bound to an event as it is, the event comes in here: that is no `true`.
      setConditions(all === true ? [] : conditions().filter(isFilled).slice(0, -1));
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
    countLabel: computed(() => {
      if (distinct?.more.value) return `${count.value}+`;
      // One more than is known to be there.
      if (inner && !inner.totalCountKnown.value) return `${count.value - 1}+`;
      return String(count.value);
    }),
    start() {
      const stop = startUnits(units);
      return () => {
        stop();
        searchServer.cancel();
      };
    },
  };
}
