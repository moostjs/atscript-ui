import { useEffect, useState } from "react";
import { Link } from "react-router";
import { clientForTable } from "@atscript/vue-demo/src/client/api/client-factory";
import { filterNavByPermissions } from "@atscript/vue-demo/src/client/domain/nav-filter";
import { DEMO_PAGES, PREFERENCES_PAGE } from "@atscript/vue-demo/src/client/domain/pages";
import { DEMO_TABLES, type DemoTable } from "@atscript/vue-demo/src/client/domain/tables";
import { useMe } from "../api/me";

export default function Page() {
  const me = useMe();
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-$l">
        <div className="as-page-eyebrow">atscript-ui demo</div>
        <h1 className="as-page-title mb-$m">Dashboard</h1>
        {/* A phone has no menu. */}
        <ul
          className="sm:hidden flex flex-col m-0 mb-$m p-0 list-none"
          data-testid="dashboard-pages"
        >
          {[...DEMO_PAGES, PREFERENCES_PAGE].map(({ path, label, icon }) => (
            <li key={path}>
              <Link to={path} className="nav-link h-fingertip-l">
                <span className={icon} aria-hidden="true" />
                <span>{label}</span>
              </Link>
            </li>
          ))}
        </ul>
        <div className="grid gap-$m grid-cols-[repeat(auto-fill,minmax(180px,1fr))]">
          {filterNavByPermissions(DEMO_TABLES, me?.permissions).map((table) => (
            <CountCard key={table.path} table={table} />
          ))}
        </div>
      </div>
    </div>
  );
}

function CountCard({ table: { path, apiPath = path, label, icon } }: { table: DemoTable }) {
  const [count, setCount] = useState<string>();
  useEffect(() => {
    clientForTable(apiPath)
      .count()
      .then(
        (rows) => setCount(String(rows)),
        () => setCount("—"),
      );
  }, [apiPath]);
  return (
    <Link
      to={`/${path}`}
      className="c8-flat scope-primary block p-$m layer-0 border-1 rounded-r2 no-underline text-current transition-colors duration-120"
    >
      <div className="flex items-center gap-$s text-callout text-current/60">
        <span className={icon} aria-hidden="true" />
        <span>{label}</span>
      </div>
      <div
        className={`text-[1.75em] font-700 tracking-[-0.02em] mt-$xs${count === undefined ? " text-current/30" : ""}`}
      >
        {count ?? "…"}
      </div>
    </Link>
  );
}
