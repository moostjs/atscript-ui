import { useLocation, useNavigate } from "react-router";
import {
  AsAnalyticalTable,
  AsChart,
  AsExportButton,
  AsFilters,
  AsNumbers,
  AsPresetPicker,
  AsTableRoot,
  useTable,
  useTableUrlQuery,
  type ConfigTab,
  type SystemPresetInput,
  type TableGroupingInput,
} from "@atscript/react-table";
import { components, types } from "../tables/cell-types";
import { useMe } from "../api/me";

const GROUPING: TableGroupingInput = {
  by: ["country", "channel", "soldAt"],
  totals: [
    { fn: "sum", field: "revenue" },
    { fn: "avg", field: "price" },
    { fn: "sum", field: "quantity" },
    { fn: "count", field: "*" },
  ],
};
const SYSTEM_PRESETS: SystemPresetInput[] = [
  {
    id: "standard",
    label: "Standard",
    content: { filters: ["soldAt", "country", "channel", "currency"] },
  },
];
const PRESET = { url: "/api/db/_presets", tableKey: "sales", systemPresets: SYSTEM_PRESETS };
const TABS: [ConfigTab, string, string][] = [
  ["groups", "Groups", "i-as-grouping"],
  ["columns", "Columns", "i-as-columns"],
  ["filters", "Filters", "i-as-filter"],
  ["sorters", "Sorters", "i-as-sorters"],
];

/** A table with totals: numbers on top, groups below, both over the filters of one table. */
export default function Page() {
  const loaded = useMe() !== undefined;
  return (
    <div
      className="flex flex-col flex-1 min-h-0 min-w-0 overflow-y-auto layer-0"
      data-testid="sales-page"
    >
      {loaded ? (
        <Sales />
      ) : (
        <div className="flex-1 grid place-items-center text-current/60" aria-busy="true">
          Loading…
        </div>
      )}
    </div>
  );
}

function Sales() {
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  // Back undoes a step: another level, another order.
  const urlQuery = useTableUrlQuery(
    {
      search,
      replace: (next) => void navigate({ search: next, hash }, { replace: true }),
      push: (next) => void navigate({ search: next, hash }),
    },
    { mode: "push" },
  );
  const table = useTable({
    ...urlQuery,
    url: "/api/db/tables/sales",
    defaultGrouping: GROUPING,
    preset: PRESET,
    // Only a group shows single rows, in a table of their own.
    queryRows: false,
  });
  return (
    <AsTableRoot table={table} types={types} components={components}>
      <header className="as-page-header flex-wrap">
        <div className="as-page-header-titles">
          <div className="as-page-header-eyebrow">atscript-ui demo · Totals</div>
          <h1 className="as-page-header-title">Sales</h1>
        </div>
        <div className="as-page-header-actions flex-wrap max-w-full">
          <AsPresetPicker />
          {/* The dialog first, then two files at once. */}
          <AsExportButton
            format="xlsx"
            filename="sales"
            content="both"
            totals
            filters
            data-testid="sales-export"
          />
          <AsExportButton direct filename="sales" csv={{ bom: true }} data-testid="sales-csv">
            {({ running, text }) => (running ? text : "CSV")}
          </AsExportButton>
          <AsExportButton
            direct
            format="xlsx"
            filename="sales"
            content="both"
            totals
            filters
            data-testid="sales-excel"
          >
            {({ running, text }) => (running ? text : "Excel")}
          </AsExportButton>
          <button type="button" className="as-page-toolbar-btn" onClick={() => table.query()}>
            <span className="i-as-refresh" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <div className="as-page-toolbar-island">
            {TABS.map(([tab, name, icon]) => (
              <button
                key={tab}
                type="button"
                className="as-page-toolbar-island-btn"
                title={name}
                onClick={() => table.showConfigDialog(tab)}
              >
                <span className={icon} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="flex flex-col flex-1 gap-$m px-$l pb-$l min-w-0">
        <div className="flex flex-wrap items-start gap-$s" data-testid="sales-filters">
          <AsFilters />
        </div>
        <AsNumbers data-testid="sales-numbers" />
        <div className="as-page-charts shrink-0" data-testid="sales-charts">
          <AsChart
            by={{ field: "soldAt", period: "month" }}
            total="revenue"
            data-testid="sales-chart-month"
          />
          <AsChart by="country" total="revenue" limit={5} data-testid="sales-chart-country" />
        </div>
        <div className="flex flex-col grow shrink-0 h-[30em] min-w-0" data-testid="sales-groups">
          <AsAnalyticalTable label="Sales by group" />
        </div>
      </div>
    </AsTableRoot>
  );
}
