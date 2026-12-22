import {
  computed,
  shallowReactive,
  shallowRef,
  type ComputedRef,
  type ShallowRef,
} from "../reactivity";
import type { FilterExpr } from "@uniqu/core";
import {
  VALUE_HELP_OPTIONS_CAP,
  createDistinctPager,
  isPickerDeclined,
  listsDictionary,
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
  /** The table's UI texts and client factory: every read asks the way the table does. */
  source: ValueHelpSourceOptions;
}): TableValuePickers {
  // A table reload builds a new definition, which drops what the pickers learned with it.
  const store = computed<PickerStore>(() => {
    void opts.tableDef.value;
    return { declined: shallowReactive(new Set()), pagers: new WeakMap(), bound: new WeakMap() };
  });
  const scope = () => opts.forceFilters.value;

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

  function boundColumn(column: ColumnDef): ColumnDef {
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
    distinctPager(column) {
      const { pagers } = store.value;
      let pager = pagers.get(column);
      if (!pager) {
        pager = createDistinctPager(column, { ...opts.source, scope });
        pagers.set(column, pager);
      }
      return pager;
    },
    boundColumn,
  };
}
