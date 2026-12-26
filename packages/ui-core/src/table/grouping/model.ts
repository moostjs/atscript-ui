import type { ColumnDef, TableDef } from "@atscript/ui";
import {
  DEV,
  prunePresetSnapshot,
  type GroupingUrl,
  type GroupingUrlReader,
  type KnownFields,
  type TableGrouping,
  type TableGroupingInput,
} from "@atscript/ui-table";
import {
  computed,
  shallowRef,
  watch,
  type ComputedRef,
  type Ref,
  type ShallowRef,
  type Unit,
} from "../../reactivity";
import { createWatcher, startUnits } from "../../units";
import type { DroppedFieldsReport, OfferedTotals } from "../types";

type Rules = typeof import("./rules");

/** Kept for the tables after the first one. */
let loaded: Rules | undefined;

const NO_COLUMNS: ColumnDef[] = [];
const NO_TOTALS: OfferedTotals = { defaults: [], all: [] };

export interface GroupingModelOptions {
  /** The app's ref; empty: the table has no grouping. */
  model: Ref<TableGroupingInput | null | undefined> | undefined;
  /** The rows come from a server, which can total them. */
  hasServer: boolean;
  tableDef: ShallowRef<TableDef | null>;
  knownFields: () => KnownFields | null;
  onFieldsDropped: (report: DroppedFieldsReport) => void;
}

/**
 * The grouping of a table. The app's ref may hold the short form, or fields this user does not have:
 * `grouping` reads it whole and pruned, and only a change is written back.
 */
export interface GroupingModel extends Unit {
  grouping: Ref<TableGrouping | null>;
  dimensions: ComputedRef<ColumnDef[]>;
  measures: ComputedRef<ColumnDef[]>;
  offered: ComputedRef<OfferedTotals>;
  /** The table has a grouping, also while it is not known yet what it offers. */
  isOn: ComputedRef<boolean>;
  /** `KnownFields.resolveGrouping`; `undefined` without a grouping or a table definition. */
  resolve: ComputedRef<KnownFields["resolveGrouping"]>;
  /** The grouping the app started the table with. */
  initial: () => TableGrouping | undefined;
  /** Loads the rules; `undefined` when there is nothing to load. */
  prepare: () => Promise<void> | undefined;
  /** Tells a developer, once, why a table without groups has none. */
  explain: () => void;
  /** Reports what `input` (default: the app's grouping) has and this table does not, once each. */
  report: (input?: TableGroupingInput) => void;
  readUrl: () => GroupingUrlReader | undefined;
  /** What an address says, laid over `start`. */
  applyUrl: (start: TableGrouping, url: GroupingUrl) => TableGrouping;
}

export function createGroupingModel(opts: GroupingModelOptions): GroupingModel {
  const { hasServer, tableDef } = opts;
  const given = opts.model ?? shallowRef<TableGroupingInput | null | undefined>(null);
  const rules = shallowRef(loaded);
  const isOn = computed(() => hasServer && !!given.value);
  let isExplained = false;
  function explain(): void {
    if (!DEV || isExplained || isOn.value) return;
    isExplained = true;
    const why = hasServer
      ? "Groups and totals need a table with a `grouping`; an empty one (`{}`) is enough."
      : "`grouping` needs a table over an endpoint, whose server totals the rows: with `rows` or an " +
        "own query function the table shows no groups and no totals.";
    console.warn(`[atscript-ui] ${why}`);
  }
  if (given.value) explain();
  // A copy: the app may edit its own in place.
  const first = isOn.value
    ? (JSON.parse(JSON.stringify(given.value)) as TableGroupingInput)
    : undefined;

  const offer = computed(() => {
    if (!isOn.value || !rules.value || !tableDef.value) return undefined;
    return { rules: rules.value, source: rules.value.groupingSourceOf(tableDef.value) };
  });
  const resolve = computed<KnownFields["resolveGrouping"]>(() => {
    const { value } = offer;
    return value && ((input) => value.rules.resolveGrouping(input, value.source));
  });
  // The same object while it says the same: a literal in a template is a new one at each render.
  const whole = computed<TableGrouping | null>((before) => {
    const next = resolve.value?.(given.value!).grouping ?? null;
    return before && next && rules.value!.sameGrouping(before, next) ? before : next;
  });
  const grouping = computed<TableGrouping | null>({
    get: () => whole.value,
    set(next) {
      if (next && whole.value && rules.value!.sameGrouping(next, whole.value)) return;
      given.value = next;
    },
  });

  let loading: Promise<void> | undefined;
  function prepare(): Promise<void> | undefined {
    if (!isOn.value || rules.value) return undefined;
    loading ??= import("./rules").then(
      (module) => {
        rules.value = loaded = module;
      },
      (error) => {
        loading = undefined;
        throw error;
      },
    );
    return loading;
  }

  const told = new Set<string>();
  function report(input = given.value): void {
    const known = opts.knownFields();
    if (!input || !known?.resolveGrouping) return;
    offer.value!.rules.checkMarks(tableDef.value!);
    const { dropped } = prunePresetSnapshot({ grouping: input }, known);
    const key = JSON.stringify(dropped?.grouping);
    if (!dropped || told.has(key)) return;
    told.add(key);
    opts.onFieldsDropped({ ...dropped, source: "model" });
    offer.value!.rules.explainMoments(dropped.grouping?.by ?? [], tableDef.value!);
  }

  return {
    grouping,
    dimensions: computed(() => {
      const { value } = offer;
      return value ? value.rules.groupingDimensions(value.source) : NO_COLUMNS;
    }),
    measures: computed(() => {
      const { value } = offer;
      return value ? value.rules.groupingMeasures(value.source) : NO_COLUMNS;
    }),
    isOn,
    resolve,
    initial: () => resolve.value?.(first ?? {}).grouping,
    offered: computed(() => {
      const { value } = offer;
      return value ? value.rules.offeredTotals(value.source) : NO_TOTALS;
    }),
    prepare,
    explain,
    report,
    readUrl: () => offer.value?.rules.readGroupingUrl,
    applyUrl: (start, url) => offer.value!.rules.applyGroupingUrl(start, url),
    start: () =>
      startUnits([
        {
          start: () =>
            watch(
              isOn,
              () => {
                prepare()?.catch((error) => {
                  console.error(
                    "[atscript-ui] The code for the groups of a table did not load.",
                    error,
                  );
                });
              },
              { immediate: true },
            ),
        },
        // A new object whenever the app's grouping changes.
        createWatcher(
          () => resolve.value?.(given.value!),
          () => report(),
        ),
      ]),
  };
}
