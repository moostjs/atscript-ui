import { useLocation, useNavigate } from "react-router";
import { AsChart, AsFilters, AsTableRoot, useTableUrlQuery } from "@atscript/react-table";
import { components, types } from "../tables/cell-types";
import { useMe } from "../api/me";

const COUNT = { fn: "count", field: "*" } as const;

/** The order of what stands in a chart: months that are a text, days that are a date, and stars. */
export default function Page() {
  const loaded = useMe() !== undefined;
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery(
    {
      search,
      replace: (next) => void navigate({ search: next, hash }, { replace: true }),
      push: (next) => void navigate({ search: next, hash }),
    },
    { mode: "push" },
  );
  return (
    <div
      className="flex flex-col flex-1 min-h-0 min-w-0 overflow-y-auto layer-0"
      data-testid="chart-order-page"
    >
      {loaded && (
        <AsTableRoot
          {...urlQuery}
          url="/api/db/tables/reviews"
          defaultGrouping={{}}
          defaultFilterFields={["orderMonth", "stars", "currency"]}
          queryRows={false}
          types={types}
          components={components}
        >
          <header className="as-page-header flex-wrap">
            <div className="as-page-header-titles">
              <div className="as-page-header-eyebrow">atscript-ui demo · Charts</div>
              <h1 className="as-page-header-title">Order of a chart</h1>
            </div>
          </header>
          <div className="flex flex-col flex-1 gap-$m px-$l pb-$l min-w-0">
            <div className="flex flex-wrap items-start gap-$s">
              <AsFilters />
            </div>
            <div className="as-page-charts shrink-0">
              <AsChart
                name="month"
                by={{ field: "orderMonth", period: "month" }}
                totalChoices={["amount", { total: COUNT, label: "Reviews" }]}
                limit={12}
                data-testid="chart-month"
              />
              <AsChart
                by="stars"
                total={COUNT}
                sort="group"
                label="Reviews by stars"
                data-testid="chart-stars"
              />
              <AsChart
                by={{ field: "reviewedOn", period: "day" }}
                total={COUNT}
                limit={31}
                label="Reviews by day"
                data-testid="chart-day"
              />
            </div>
          </div>
        </AsTableRoot>
      )}
    </div>
  );
}
