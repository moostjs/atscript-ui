import type { ReactNode } from "react";
import type { ColumnDef, ValueHelpInfo } from "@atscript/ui";
import * as table from "../index";
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsKpis,
  AsPresetsAppProvider,
  AsTable,
  AsTableActions,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  type AsRow,
  type ChartPoint,
  type KpiTile,
  type AsTableHandle,
  type AsTableRootProps,
  type AsTableControls,
  type UseAsTableGridOptions,
  type UseTableOptions,
} from "../index";
import { sweep, type Counter } from "../../../react-form/src/__tests__/render-counts";
import { salesServer } from "./sales";
import { products, server } from "./server";
import { QvCustomer } from "../../../ui-core/src/__tests__/fixtures/quick-view.as";

const DATA = products(4);
const API = server();
const SALES = await salesServer();

const column = (path: string, type = "text"): ColumnDef =>
  ({ path, label: path, type, sortable: true, filterable: true }) as unknown as ColumnDef;
const columns = () => [column("name"), column("price", "number")];
const choice = (): ColumnDef => ({
  ...column("status"),
  options: [
    { key: "on", label: "On" },
    { key: "off", label: "Off" },
  ] as never,
});
/** With a list and a function in each, as an app may have them. */
const rowsOfPage = (): AsRow[] =>
  DATA.map(({ id, name, price, tags }) => ({
    id,
    name: `${name}!`,
    price,
    tags: tags.map((tag) => ({ tag })),
    open: () => id,
  }));

/** Everything a table takes as an object or a function, new at each call. */
const inline = (): UseTableOptions => ({
  limit: 10,
  rowValueFn: (row) => row.id,
  forceSorters: [{ field: "price", direction: "asc" }],
  forceFilters: { status: "on" },
  alwaysSelected: ["id"],
  rowActions: {
    exclude: ["nothing"],
    extra: [
      { name: "open", label: "Open", onInvoke: () => {} },
      { name: "go", label: "Go", href: (row) => `/${String(row.id)}` },
    ],
  },
  filters: { name: [{ type: "contains", value: ["Prod"] }] },
  filterFields: ["name", "status"],
  selectedRows: ["p1"],
  sorters: [{ field: "name", direction: "asc" }],
  pagination: { page: 1, itemsPerPage: 10 },
  onFiltersChange: () => {},
  onSortersChange: () => {},
  onSelectedRowsChange: () => {},
  onMainAction: () => {},
  onAction: () => {},
  onError: () => {},
});
const ownRows = (): UseTableOptions => ({ ...inline(), rows: rowsOfPage(), columns: columns() });
const remote = (): UseTableOptions => ({
  ...inline(),
  url: API.url,
  clientFactory: API.clientFactory,
  queryFn: undefined,
});

const grouped = (): UseTableOptions => ({
  url: SALES.url,
  clientFactory: SALES.clientFactory,
  queryRows: false,
  grouping: { by: ["country", { field: "soldAt", period: "month" }] },
  onGroupingChange: () => {},
  filters: { channel: [{ type: "eq", value: ["web"] }] },
});
const TOTALS = () => [{ fn: "sum" as const, field: "revenue" }];

const TILES = (): KpiTile[] => [
  { total: { fn: "sum", field: "revenue" }, better: "more", target: () => 100 },
  { total: { fn: "count", field: "*" }, status: ({ value }) => (value > 1 ? "good" : "error") },
];

const POINT = (): ChartPoint => ({
  key: "a",
  value: "a",
  text: "A",
  label: "1",
  size: 1,
  start: 0,
  share: 100,
  isChosen: false,
  isRest: false,
  isEmptyGroup: false,
  canChoose: true,
  part: 100,
  partText: "100%",
  entry: { value: 1 },
});

const gridOptions = (): UseAsTableGridOptions => ({
  select: "multi",
  rowActionsColumn: "last",
  rowClass: (row) => `row-${String(row.id)}`,
  rowAttrs: (row, { index }) => ({
    title: String(row.name),
    style: { opacity: 1 },
    "data-index": index,
    onClick: () => void row,
    onContextMenu: () => {},
  }),
  rowSelectable: (row) => (row.id === "p2" ? "Not this one" : true),
  rowDelete: { label: "Remove", confirm: "Sure?" },
  rowStatus: () => ({ status: "info", text: "New" }),
  cellStatus: { price: () => ({ status: "good", text: "Fine" }) },
  quickView: { status: { fields: ["name"], href: (id) => `/${String(id)}` } },
  columnMenu: { sort: true, hide: true },
  onRowClick: () => {},
  onRowDoubleClick: () => {},
});

const root = () => ({
  types: { ...createDefaultCellTypes() },
  components: {},
  controls: { confirmDialog: null } as AsTableControls,
});

/** The hook is called in the component that makes the table. */
const beside =
  (use: (table: AsTableHandle) => unknown, options: () => UseTableOptions = ownRows) =>
  (counter: Counter) =>
    function Page(): ReactNode {
      counter.one();
      const table = useTableOf(options());
      use(table);
      return (
        <AsTableRoot table={table} {...root()}>
          <AsTable {...gridOptions()} />
        </AsTableRoot>
      );
    };
const useTableOf = table.useTable;

/** The same, and no `<AsTable>` renders the rows: the hook does. */
const alone =
  (use: (table: AsTableHandle) => unknown, options: () => UseTableOptions = ownRows) =>
  (counter: Counter) =>
    function Page(): ReactNode {
      counter.one();
      const table = useTableOf(options());
      use(table);
      return <AsTableRoot table={table} {...root()} />;
    };

/** The hook is called below the table, by a component that renders with the page. */
const below =
  (use: () => unknown, options: () => UseTableOptions = ownRows, rows?: ReactNode) =>
  (counter: Counter) => {
    function Below() {
      counter.one();
      use();
      return null;
    }
    return function Page(): ReactNode {
      return (
        <AsPresetsAppProvider app="spec">
          <AsTableRoot {...options()} {...root()}>
            <Below />
            {rows === undefined ? <AsTable {...gridOptions()} /> : rows}
          </AsTableRoot>
        </AsPresetsAppProvider>
      );
    };
  };

const both = (name: string, use: (table: AsTableHandle) => unknown, make = beside) => ({
  [name]: make(use),
  [`${name}: from a server`]: make(use, remote),
});

/** The component gets new props from a page that reads all the table says. */
const component = (name: string, children: () => AsTableRootProps["children"]) => {
  const page = (options: () => UseTableOptions) => (counter: Counter) =>
    function Page(): ReactNode {
      counter.one();
      const own = useTableOf(options());
      table.useTableState(undefined, own);
      return (
        <AsTableRoot table={own} {...root()}>
          {children()}
        </AsTableRoot>
      );
    };
  return { [name]: page(ownRows), [`${name}: from a server`]: page(remote) };
};

const row = (): AsRow => rowsOfPage()[1]!;
const DICTIONARY = { url: "/db/makers", targetField: "id" } as unknown as ValueHelpInfo;

sweep(
  table,
  {
    ...both("useTable", () => {}),
    ...both("useTableState", (t) => table.useTableState(undefined, t)),
    ...both("useTableState: a new object", (t) => {
      table.useTableState((s) => ({ total: s.totalCount, page: s.pagination.page }), t);
    }),
    ...both("useTableState: a new object with rows", (t) => {
      table.useTableState((s) => ({ rows: s.results, picked: s.selectedRowObjects }), t);
    }),
    ...both("useTableState: a new array", (t) => {
      table.useTableState((s) => [...s.results], t);
    }),
    ...both("useTableState: mapped rows", (t) => {
      table.useTableState((s) => s.results.map((r) => ({ label: r.name })), t);
    }),
    ...both("useTableState: objects in an object", (t) => {
      table.useTableState(
        (s) => ({ names: s.results.map((r) => r.name), last: { of: s.columns.length } }),
        t,
      );
    }),
    ...both("useTableState: its actions", (t) => {
      table.useTableState((s) => s.actions.row, t);
      table.useTableState((s) => ({ ...s.actions }), t);
      table.useTableState((s) => ({ ...s.preset }), t);
    }),
    useTableContext: below(() => table.useTableContext()),

    ...both(
      "useAsTableGrid",
      (t) => {
        const grid = table.useAsTableGrid(gridOptions(), t);
        table.useAsTableLayout(grid);
        table.useAsTableHeader(grid);
        table.useAsTableProps(grid);
        table.useAsTableRows(grid);
        table.useAsTableStatus(grid);
        table.useAsColumnStyles(grid);
        table.useAsSelectAll(grid);
      },
      alone,
    ),
    ...both(
      "useAsTableGrid: its own rows and columns",
      (t) => {
        const grid = table.useAsTableGrid(
          { ...gridOptions(), rows: rowsOfPage(), columns: columns() },
          t,
        );
        table.useAsTableLayout(grid);
        table.useAsTableHeader(grid);
        table.useAsTableRows(grid);
        table.useAsColumnStyles(grid);
      },
      alone,
    ),
    "useAsTableGrid: below": below(
      () => {
        const grid = table.useAsTableGrid(gridOptions());
        table.useAsTableRows(grid);
        table.useAsTableLayout(grid);
      },
      ownRows,
      null,
    ),
    ...both(
      "useAsWindowTableGrid",
      (t) => {
        const grid = table.useAsWindowTableGrid({ ...gridOptions(), rows: 3 } as never, t);
        table.useAsTableLayout(grid);
        table.useAsTableHeader(grid);
        table.useAsTableRows(grid);
        table.useAsWindowScrollbar({ thumbMinHeight: 20 }, t);
      },
      alone,
    ),
    ...only((t) => {
      const grid = table.useAsTableGrid(gridOptions(), t);
      return {
        useAsTableLayout: () => table.useAsTableLayout(grid),
        useAsTableHeader: () => table.useAsTableHeader(grid),
        useAsTableProps: () => table.useAsTableProps(grid),
        useAsTableRows: () => table.useAsTableRows(grid),
        useAsTableStatus: () => table.useAsTableStatus(grid),
        useAsColumnStyles: () => table.useAsColumnStyles(grid),
        useAsSelectAll: () => table.useAsSelectAll(grid),
      };
    }),
    ...both("useAsWindowScrollbar", (t) => table.useAsWindowScrollbar({}, t)),
    ...both("useAsSelectionBanner", (t) => table.useAsSelectionBanner("page", t)),
    ...both("useAsExportButton", (t) => table.useAsExportButton({ filename: "a" }, t)),
    ...both("useAsExportDialog", (t) =>
      table.useAsExportDialog(table.useAsExportButton({ format: "xlsx" }, t), {}, t),
    ),
    useAsHeaderLabel: beside(() => table.useAsHeaderLabel(column("name"))),
    useAsCellComponents: below(() => table.useAsCellComponents(columns())),
    useAsControls: below(() => table.useAsControls({ confirmDialog: () => null } as never)),
    useAsRowCells: below(() => table.useAsRowCells(row(), 0, columns(), () => true)),
    useAsTableMaps: below(() => table.useAsTableMaps()),
    useAsColumnMenu: beside(() =>
      table.useAsColumnMenu({
        column: column("name"),
        sort: "asc",
        filters: [{ type: "eq", value: ["a"] }],
        columnMenu: { sort: true, filters: true },
        width: { w: "10em", d: "8em" },
        onSort: () => {},
        onHide: () => {},
        onFilter: () => {},
        onFiltersOff: () => {},
        onResetWidth: () => {},
      }),
    ),
    useCellItems: below(() => table.useCellItems(row(), column("tags", "array"))),
    useCellStatus: below(() => table.useCellStatus(row(), column("name"))),
    useCellText: below(() => table.useCellText(row(), column("name"))),
    ...both("useConditionFormat", (t) => table.useConditionFormat({ draft: true }, t)),
    useDistinctPicker: beside(
      (t) => table.useDistinctPicker(column("name"), { limit: 5 }, t),
      remote,
    ),
    ...both("useTableActions", (t) => table.useTableActions(t)),
    ...both("useTableExport", (t) => table.useTableExport(t)),
    ...both("useTableFilter", (t) => table.useTableFilter(column("name"), t)),
    ...both("useTableNavBridge", (t) => table.useTableNavBridge({ mode: "multi" }, t)),
    ...both(
      "useTableRenderer",
      (t) =>
        table.useTableRenderer(
          {
            select: "multi",
            columns: columns(),
            rowSelectable: () => true,
            rowDelete: { label: "Remove" },
            rowActionsColumn: "last",
          },
          t,
        ),
      alone,
    ),
    ...both("useTableSearch", (t) => table.useTableSearch(t)),
    useAsActionItem: beside(() =>
      table.useAsActionItem({
        action: { name: "a", label: "A" } as never,
        href: undefined,
        onSelect: () => {},
        onNewTab: () => {},
      }),
    ),
    ...both("useAsRowActions", (t) => table.useAsRowActions({ row: row() }, t)),
    ...both("useAsRowActions: its own actions", (t) =>
      table.useAsRowActions(
        { row: row(), pk: { id: "p1" }, actions: [{ name: "a", label: "A" } as never] },
        t,
      ),
    ),
    useAsActionsToolbar: beside(
      (t) => table.useAsActionsToolbar({ level: "auto" }, t),
      () => ({ ...ownRows(), rows: DATA.map(({ id, name }) => ({ id, name })) }),
    ),
    "useAsActionsToolbar: from a server": beside(
      (t) => table.useAsActionsToolbar({ level: "auto" }, t),
      remote,
    ),
    useAsDragScroll: beside(() => table.useAsDragScroll()),
    ...both("useAsFilterBar", (t) =>
      table.useAsFilterBar({ fields: ["name", "price"], maxVisible: 1 }, t),
    ),
    useAsFilterFold: beside(() => table.useAsFilterFold()),
    ...both("useAsFilterDialog", (t) => table.useAsFilterDialog(t)),
    ...both("useAsFilterField", (t) => table.useAsFilterField(column("name"), t)),
    useAsFilterInput: beside(() =>
      table.useAsFilterInput({
        column: column("price", "number"),
        condition: { type: "eq", value: [1] },
        filterType: "number",
        onChange: () => {},
      }),
    ),
    ...both("useFilterSummary", (t) => table.useFilterSummary(t)),
    ...both("useAsQuickView", (t) => table.useAsQuickView(t)),
    ...both("useAsQuickViewWindow", (t) => table.useAsQuickViewWindow(t)),
    useAsQuickViewName: below(() => table.useAsQuickViewName(row(), column("status"))),
    useAsFacts: below(() => table.useAsFacts(QvCustomer, { id: 1, city: "Bonn" }, ["city"])),
    ...both("useAsResidualFilter", (t) =>
      table.useAsResidualFilter({ $or: [{ name: "a" }, { name: "b" }] }, 0, t),
    ),
    ...both("useAsTemporalValue", (t) =>
      table.useAsTemporalValue(column("name", "date"), "2026-01-01", "date", t),
    ),
    ...both("useAsFilterValues", (t) => {
      const { table: values } = table.useAsFilterValues(
        { column: choice(), value: [{ type: "eq", value: ["a"] }], onChange: () => {} },
        t,
      );
      table.useTableState(undefined, values);
    }),
    useAsValueHelpToolbar: beside((t) => table.useAsValueHelpToolbar(t)),
    ...both("useAsValuePicker", (t) => table.useAsValuePicker(column("name"), t)),
    useValueHelpTable: beside(() => {
      const dictionary = table.useValueHelpTable(
        { ...DICTIONARY },
        { filter: { a: 1 }, pinned: ["a"], onPick: () => {} },
      );
      table.useTableState(undefined, dictionary);
    }),
    ...both("useAsActionForm", (t) => table.useAsActionForm(t)),
    useAsChipRow: beside(() => table.useAsChipRow(["a", "b"])),
    ...both("useAsConfigDialog", (t) => table.useAsConfigDialog(t)),
    ...both("useAsConfirm", (t) => table.useAsConfirm(t)),
    ...both("useAsNotLoaded", (t) => table.useAsNotLoaded(t)),
    ...both("useAsConfigTabs", (t) => table.useAsConfigTabs(t)),
    ...both("useTableOfflineNote", (t) => table.useTableOfflineNote(t)),
    useNetworkStatus: beside(() => table.useNetworkStatus()),
    useTableTotals: beside(
      (t) =>
        table.useTableTotals(
          {
            by: { field: "country" },
            totals: TOTALS(),
            limit: 5,
            sort: { direction: "desc" },
            ownFilter: false,
          },
          t,
        ),
      grouped,
    ),
    "useTableTotals: below": below(() => table.useTableTotals({ totals: TOTALS() }), grouped, null),
    "useTableTotals: without a grouping": beside((t) => table.useTableTotals({}, t), remote),
    useTableChart: beside((t) => {
      const chart = table.useTableChart(
        { by: { field: "country" }, total: { fn: "sum", field: "revenue" } },
        t,
      );
      const { show } = table.useAsChartShown(chart.points);
      table.useAsChartList({ chart, show });
    }, grouped),
    "useTableChart: below": below(
      () => table.useTableChart({ by: { field: "soldAt", period: "month" }, trend: true }),
      grouped,
      null,
    ),
    useAsChartShown: beside(() => table.useAsChartShown([POINT()])),
    useAsChartList: beside(() =>
      table.useAsChartList({
        chart: { points: [POINT()], type: "bars", ref: undefined, choose: () => {} },
        show: () => {},
      }),
    ),
    useTableKpis: beside(
      (t) => table.useTableKpis({ tiles: TILES(), compare: "year", total: "revenue" }, t),
      grouped,
    ),
    "useTableKpis: below": below(
      () => table.useTableKpis({ tiles: TILES(), compare: false }),
      grouped,
      null,
    ),
    useTableGroups: beside((t) => {
      const groups = table.useTableGroups({ pageSize: 2 }, t);
      table.useAsGroupsStatus(groups, t);
    }, grouped),
    useAsGroupsStatus: beside(
      (t) =>
        table.useAsGroupsStatus({ error: null, isEmpty: true, refresh: async () => undefined }, t),
      grouped,
    ),
    useAsGroupRowsTable: beside((t) => {
      const rows = table.useAsGroupRowsTable({ filter: { country: "DE" }, search: "a" }, t);
      table.useTableState(undefined, rows);
    }, grouped),
    useAsGroupingBar: beside((t) => {
      const { levels, totals } = table.useAsGroupingBar(t);
      for (const row of levels.rows) levels.getDragProps(row);
      for (const row of totals.rows) totals.getWordProps(row);
    }, grouped),
    useAsGroupingConfig: beside((t) => {
      table.useAsGroupingConfig(
        {
          value: { by: [{ field: "country" }], totals: TOTALS() },
          onChange: () => {},
        },
        t,
      );
    }, grouped),
    useAsFullNames: beside(() => table.useAsFullNames()),
    useAsOrderableList: beside(() =>
      table.useAsOrderableList({
        items: [{ id: "a" }, { id: "b" }],
        getValue: (item) => item.id,
        getLabel: (item) => item.id,
        value: ["a"],
        onChange: () => {},
        disabled: ["b"],
      }),
    ),
    useAsSorterList: beside(() =>
      table.useAsSorterList({
        value: [{ field: "name", direction: "asc" }],
        onChange: () => {},
        forceSorters: [{ field: "price", direction: "asc" }],
      }),
    ),
    useAppPrefs: below(() => table.useAppPrefs({ url: "/db/_presets", fetch: refused } as never)),
    usePresets: below(() =>
      table.usePresets({ url: "/db/_presets", tableKey: "a", fetch: refused } as never),
    ),
    useAsPresetManager: beside((t) => table.useAsPresetManager(t)),
    useAsPresetPicker: beside((t) => table.useAsPresetPicker(t)),
    useTableUrlQuery: (counter) =>
      function Page(): ReactNode {
        counter.one();
        const urlQuery = table.useTableUrlQuery(
          { search: "?name=~Prod", replace: () => {}, push: () => {} },
          { prefix: "t", preserveKeys: () => false },
        );
        const own = useTableOf({ ...remote(), ...urlQuery });
        table.useTableState((s) => ({ filters: s.filters }), own);
        return <AsTableRoot table={own} />;
      },
    useCellLocale: below(() => table.useCellLocale()),
    ...component("AsTableRoot", () => (state) => <output>{state.totalCount}</output>),
    ...component("AsTable", () => (
      <AsTable
        {...gridOptions()}
        cells={{ name: ({ value }) => String(value) }}
        headers={{ name: ({ column }) => column.label }}
        renderEmpty={() => "Nothing"}
      />
    )),
    ...component("AsTable: its own rows and columns", () => (
      <AsTable {...gridOptions()} rows={rowsOfPage()} columns={columns()} />
    )),
    ...component("AsWindowTable", () => <AsWindowTable {...gridOptions()} rows={3} />),
    AsAnalyticalTable: below(
      () => {},
      grouped,
      <>
        <AsAnalyticalTable renderGroup={({ text }) => text} onOpenRows={() => {}} />
      </>,
    ),
    ...component("AsKpis", () => (
      <>
        <AsKpis tiles={TILES()} compare="year" total={{ fn: "count", field: "*" }} />
        <AsKpis
          tiles={TILES()}
          date="soldAt"
          compare="before"
          onTotalChange={() => {}}
          renderTile={({ label, text }) => <b>{`${label} ${text}`}</b>}
        />
      </>
    )),
    ...component("AsChart", () => (
      <>
        <AsChart by={{ field: "country" }} total={{ fn: "count", field: "*" }} />
        <AsChart by="soldAt" total="revenue" renderHead={({ title, id }) => <b id={id}>{title}</b>}>
          {(drawing) => <table.AsChartColumns {...drawing} />}
        </AsChart>
        <AsChart by="soldAt" total="revenue" type="line" trend />
        <AsChart by="country" total={{ fn: "count", field: "*" }} type="donut" />
      </>
    )),
    ...component("AsFilters", () => <AsFilters maxVisible={1} />),
    ...component("AsTableActions", () => <AsTableActions />),
  },
  { mount: 6, again: 3 },
);

async function refused(): Promise<never> {
  throw new Error("There is no server.");
}

/** Each hook alone with a grid of the same component. */
function only(hooks: (table: AsTableHandle) => Record<string, () => unknown>) {
  const names = [
    "useAsTableLayout",
    "useAsTableHeader",
    "useAsTableProps",
    "useAsTableRows",
    "useAsTableStatus",
    "useAsColumnStyles",
    "useAsSelectAll",
  ];
  return Object.fromEntries(names.map((name) => [name, alone((t) => hooks(t)[name]!())]));
}
