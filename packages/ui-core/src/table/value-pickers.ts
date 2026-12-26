import {
  computed,
  shallowReactive,
  shallowRef,
  type ComputedRef,
  type Ref,
  type ShallowRef,
} from "../reactivity";
import type { FilterExpr } from "@uniqu/core";
import { amountFilterDigits, filtersToUniqueryFilter, type FieldFilters } from "@atscript/ui-table";
import {
  VALUE_HELP_OPTIONS_CAP,
  createDistinctPager,
  isPickerDeclined,
  knownValueHelpCodes,
  listsDictionary,
  mergeFilters,
  parentPrefix,
  valueHelpDropdown,
  valueHelpKey,
  valueHelpSource,
  valuePickerMode,
  type ColumnDef,
  type DistinctPager,
  type TableDef,
  type ValueHelpSourceOptions,
} from "@atscript/ui";
import type { TableValuePickers } from "./types";

/** What a table's pickers learned — per loaded definition. */
interface PickerStore {
  /** Dictionaries the server declined (4xx); reactive, so a field switches to free text. */
  declined: Set<string>;
  pagers: WeakMap<ColumnDef, DistinctPager>;
  bound: WeakMap<ColumnDef, ShallowRef<ColumnDef>>;
}

/** `state.valuePickers` — see `TableValuePickers`. */
export function createValuePickers(opts: {
  tableDef: ShallowRef<TableDef | null>;
  forceFilters: ComputedRef<FilterExpr | undefined>;
  filters: Ref<FieldFilters>;
  residualFilters: Ref<FilterExpr[]>;
  /** The table's UI texts and client factory: every read asks the way the table does. */
  source: ValueHelpSourceOptions;
}): TableValuePickers {
  // A table reload builds a new definition, which drops what the pickers learned with it.
  const store = computed<PickerStore>(() => {
    void opts.tableDef.value;
    return { declined: shallowReactive(new Set()), pagers: new WeakMap(), bound: new WeakMap() };
  });
  // One column per number of digits, so that what is kept per column is kept.
  const typed = new WeakMap<ColumnDef, Map<number, ColumnDef>>();
  function filterColumn(column: ColumnDef): ColumnDef {
    if (!column.minor || column.minorDigits !== undefined) return column;
    const minorDigits = amountFilterDigits(column, {
      tableDef: opts.tableDef.value,
      filters: opts.filters.value,
      exprs: [opts.forceFilters.value, ...opts.residualFilters.value],
    });
    if (minorDigits === undefined) return column;
    let byDigits = typed.get(column);
    if (!byDigits) typed.set(column, (byDigits = new Map()));
    let own = byDigits.get(minorDigits);
    if (!own) byDigits.set(minorDigits, (own = { ...column, minorDigits }));
    return own;
  }

  // The amounts of the currencies the table shows: those of others would be read with wrong digits.
  const scopeOf = (column: ColumnDef) => () => {
    const { currencyRefField } = column;
    const field = column.minor && currencyRefField && parentPrefix(column.path) + currencyRefField;
    const conditions = field ? opts.filters.value[field] : undefined;
    const currency = field && conditions && filtersToUniqueryFilter({ [field]: conditions });
    return currency ? mergeFilters(opts.forceFilters.value, currency) : opts.forceFilters.value;
  };

  function loadOptions(column: ColumnDef, into: ShallowRef<ColumnDef>): void {
    // read in the browser only: a server render asks nothing
    if (typeof window === "undefined") return;
    const info = column.valueHelpInfo!;
    void (async () => {
      try {
        const source = valueHelpSource(info, opts.source);
        const read = await source.search({
          limit: VALUE_HELP_OPTIONS_CAP + 1,
          filter: info.filter,
        });
        const options = valueHelpDropdown(read.items, await source.resolve(), info);
        if (!options) return;
        const { valueHelpInfo: _picker, ...rest } = column;
        into.value = { ...rest, options };
      } catch {
        // no verdict here: the dictionary picker stays
      }
    })();
  }

  function boundColumn(given: ColumnDef): ColumnDef {
    const column = filterColumn(given);
    if (!listsDictionary(column)) return column;
    const { bound } = store.value;
    let loaded = bound.get(column);
    if (!loaded) {
      loaded = shallowRef(column);
      bound.set(column, loaded);
      loadOptions(column, loaded);
    }
    return loaded.value;
  }

  return {
    mode: (column) => valuePickerMode(boundColumn(column), store.value.declined),
    decline(info, err) {
      if (isPickerDeclined(err)) store.value.declined.add(valueHelpKey(info));
    },
    distinctPager(given) {
      const column = filterColumn(given);
      const { pagers } = store.value;
      let pager = pagers.get(column);
      if (!pager) {
        pager = createDistinctPager(column, { ...opts.source, scope: scopeOf(column) });
        pagers.set(column, pager);
      }
      return pager;
    },
    boundColumn,
    filterColumn,
    knownCodes: (info, values) => knownValueHelpCodes(info, values, opts.source),
  };
}
