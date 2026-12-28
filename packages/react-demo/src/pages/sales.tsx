import { useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router";
import {
  AsAnalyticalTable,
  AsChart,
  AsExportButton,
  AsFilters,
  AsKpis,
  AsPresetPicker,
  AsTableRoot,
  browserPresets,
  useTable,
  useTableUrlQuery,
  type ChartByChoice,
  type ConfigTab,
  type GroupingTotal,
  type KpiTile,
  type SystemPresetInput,
  type TableGroupingInput,
} from "@atscript/react-table";
import { getDemoTable } from "@atscript/vue-demo/src/client/domain/tables";
import { areViewsMoved } from "@atscript/vue-demo/src/client/domain/views-place";
import { ChartKinds } from "../components/chart-kinds";
import { components, types } from "../tables/cell-types";
import { ViewsPlace } from "../tables/views-place";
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
    content: {
      filters: ["soldAt", "country", "channel", "currency"],
      // Key figures need a period to compare. The user can take it away.
      filterOps: { soldAt: [{ type: "eq", value: ["year"] }] },
    },
  },
];
/** All three pages have the same views, for the same `tableKey`, wherever they are. */
const VIEWS = { tableKey: "sales", systemPresets: SYSTEM_PRESETS };
const TABS: [ConfigTab, string, string][] = [
  ["groups", "Groups", "i-as-grouping"],
  ["filters", "Filters", "i-as-filter"],
];

const TILES: KpiTile[] = [
  { total: "revenue", better: "more" },
  { total: { fn: "count", field: "*" }, label: "Sales", better: "more" },
  { total: "price" }, // Neither more nor less is better.
  { total: "shippingCost", better: "less" },
];

/** Where a click on a group of the last level leads. */
const ROWS_IN = { inside: "Inside", dialog: "Dialog", page: "Page" };

/**
 * A table with totals: key figures on top, then charts, then groups, all over the filters of one table.
 * Three pages: `/sales`, `/sales-browser` (saved views in the browser) and `/sales-fold` (the filter
 * bar as one line; `/sales-fold/2`: two fields in it, the others behind a button).
 */
export default function Page() {
  const loaded = useMe() !== undefined;
  const page = useLocation().pathname.split("/")[1]!;
  return (
    <div
      className="flex flex-col flex-1 min-h-0 min-w-0 overflow-y-auto layer-0"
      data-testid="sales-page"
    >
      {loaded ? (
        <Sales key={page} page={page} />
      ) : (
        <div className="flex-1 grid place-items-center text-current/60" aria-busy="true">
          Loading…
        </div>
      )}
    </div>
  );
}

function Sales({ page }: { page: string }) {
  const { label = "Sales", presetsInBrowser = false } = getDemoTable(page) ?? {};
  const { search, hash } = useLocation();
  const isFolding = page !== "sales";
  const maxVisible = Number(useParams().visible) || undefined;
  const me = useMe();
  const [isMoved, setIsMoved] = useState(areViewsMoved);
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
    preset:
      presetsInBrowser && !isMoved
        ? { ...VIEWS, store: browserPresets({ user: me?.username }) }
        : { ...VIEWS, url: "/api/db/_presets" },
    // Only a group shows single rows, in a table of their own.
    queryRows: false,
    onMainAction: (row) => void navigate(`/sales/${String(row.id)}/edit`),
  });
  // A click on a tile shows its number in the charts.
  const [total, setTotal] = useState<string | GroupingTotal>("revenue");
  const [rowsIn, setRowsIn] = useState<keyof typeof ROWS_IN>("inside");
  return (
    <AsTableRoot table={table} types={types} components={components}>
      <header className="as-page-header flex-wrap">
        <div className="as-page-header-titles">
          <div className="as-page-header-eyebrow">atscript-ui demo · Totals</div>
          <h1 className="as-page-header-title">{label}</h1>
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
      {presetsInBrowser && me && (
        <ViewsPlace user={me.username} isMoved={isMoved} onChange={setIsMoved} />
      )}
      <div className="flex flex-col flex-1 gap-$m px-$l pb-$l min-w-0">
        <div className="flex flex-wrap items-start gap-$s" data-testid="sales-filters">
          <AsFilters fold={isFolding} maxVisible={isFolding ? maxVisible : undefined} />
        </div>
        <AsKpis
          tiles={TILES}
          compare="year"
          total={total}
          onTotalChange={setTotal}
          data-testid="sales-kpis"
        />
        <div className="as-page-charts shrink-0" data-testid="sales-charts">
          <ByMonth total={total} />
          <ByCountry total={total} />
        </div>
        <div className="flex items-center justify-end gap-$s shrink-0 text-callout">
          <span aria-hidden="true">Rows of a group</span>
          <ChartKinds label="Rows of a group" kinds={ROWS_IN} kind={rowsIn} onChange={setRowsIn} />
        </div>
        <div className="flex flex-col grow shrink-0 h-[30em] min-w-0" data-testid="sales-groups">
          <AsAnalyticalTable
            label="Sales by group"
            groupRows={{ open: rowsIn, href: "/sales-list" }}
          />
        </div>
      </div>
    </AsTableRoot>
  );
}

const MONTH_KINDS = { columns: "Columns", line: "Line" };

interface ChartProps {
  total: string | GroupingTotal;
}

function ByMonth({ total }: ChartProps) {
  const [kind, setKind] = useState<keyof typeof MONTH_KINDS>("columns");
  const [hasTrend, setHasTrend] = useState(false);
  const inTime = { type: kind, trend: hasTrend };
  // The user can ask this chart another question, at its title.
  const byChoices: ChartByChoice[] = [
    { by: { field: "soldAt", period: "month" }, ...inTime },
    { by: { field: "soldAt", period: "quarter" }, ...inTime },
    "country",
    "channel",
  ];
  return (
    <AsChart
      name="main"
      byChoices={byChoices}
      total={total}
      data-testid="sales-chart-month"
      renderTools={() => (
        <>
          <ChartKinds label="Chart by month" kinds={MONTH_KINDS} kind={kind} onChange={setKind} />
          <span className="as-segment">
            <button
              type="button"
              className="as-segment-btn"
              aria-pressed={hasTrend}
              onClick={() => setHasTrend(!hasTrend)}
            >
              Trend
            </button>
          </span>
        </>
      )}
    />
  );
}

const COUNTRY_KINDS = { bars: "Bars", donut: "Donut", pie: "Pie" };

function ByCountry({ total }: ChartProps) {
  const [kind, setKind] = useState<keyof typeof COUNTRY_KINDS>("bars");
  return (
    <AsChart
      by="country"
      total={total}
      type={kind}
      limit={5}
      data-testid="sales-chart-country"
      renderTools={() => (
        <ChartKinds label="Chart by country" kinds={COUNTRY_KINDS} kind={kind} onChange={setKind} />
      )}
    />
  );
}
