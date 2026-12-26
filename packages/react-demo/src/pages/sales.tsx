import { useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
  AsAnalyticalTable,
  AsChart,
  AsFilters,
  AsNumbers,
  AsPresetPicker,
  AsTableRoot,
  useTable,
  useTableUrlQuery,
  type ConfigTab,
  type GroupingTotal,
  type SystemPresetInput,
  type TableGroupingInput,
} from "@atscript/react-table";
import { ChartKinds } from "../components/chart-kinds";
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

/** A table with totals: numbers on top, then charts, then groups, all over the filters of one table. */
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
        <div className="as-page-header-actions">
          <AsPresetPicker />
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
          <ByMonth />
          <ByCountry />
        </div>
        <div className="flex flex-col grow shrink-0 h-[30em] min-w-0" data-testid="sales-groups">
          <AsAnalyticalTable label="Sales by group" />
        </div>
      </div>
    </AsTableRoot>
  );
}

const MONTH_KINDS = { columns: "Columns", line: "Line" };

function ByMonth() {
  const [kind, setKind] = useState<keyof typeof MONTH_KINDS>("columns");
  const [hasTrend, setHasTrend] = useState(false);
  return (
    <div className="flex flex-col gap-$s min-w-0">
      <div className="flex flex-wrap items-center gap-x-$m gap-y-$xs min-h-fingertip-l">
        <ChartKinds label="Chart by month" kinds={MONTH_KINDS} kind={kind} onChange={setKind} />
        <label className="inline-flex items-center gap-$xs cursor-pointer">
          <input
            type="checkbox"
            checked={hasTrend}
            onChange={(event) => setHasTrend(event.target.checked)}
          />{" "}
          Trend
        </label>
      </div>
      <AsChart
        by={{ field: "soldAt", period: "month" }}
        total="revenue"
        type={kind}
        trend={hasTrend}
        className="grow"
        data-testid="sales-chart-month"
      />
    </div>
  );
}

const COUNTRY_KINDS = { bars: "Bars", donut: "Donut", pie: "Pie" };
// An average has no parts: its donut is drawn as bars.
const COUNTRY_TOTALS: Record<string, GroupingTotal> = {
  Revenue: { fn: "sum", field: "revenue" },
  "Average price": { fn: "avg", field: "price" },
  Rows: { fn: "count", field: "*" },
};

function ByCountry() {
  const [kind, setKind] = useState<keyof typeof COUNTRY_KINDS>("bars");
  const [total, setTotal] = useState("Revenue");
  return (
    <div className="flex flex-col gap-$s min-w-0">
      <div className="flex flex-wrap items-center gap-x-$m gap-y-$xs min-h-fingertip-l">
        <ChartKinds label="Chart by country" kinds={COUNTRY_KINDS} kind={kind} onChange={setKind} />
        <select
          aria-label="Total by country"
          className="scope-primary layer-0 i8-bare h-fingertip-m px-$xs text-callout cursor-pointer"
          value={total}
          onChange={(event) => setTotal(event.target.value)}
        >
          {Object.keys(COUNTRY_TOTALS).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>
      <AsChart
        by="country"
        total={COUNTRY_TOTALS[total]}
        type={kind}
        limit={5}
        className="grow"
        data-testid="sales-chart-country"
      />
    </div>
  );
}
