import { useState } from "react";
import { Client } from "@atscript/db-client";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  type AsRow,
  type ClientFactory,
  type LocalRowAction,
  type RowActionsConfig,
} from "@atscript/react-table";
import { components, types } from "../tables/cell-types";
import { useMe } from "../api/me";

const edit = (row: AsRow) => `/customers/${String(row.id)}/edit`;

// As an address in the data of a row may be: it leaves a flag where it runs.
const script = () => "javascript:void(sessionStorage.setItem('hacked','1'))";

/** An app without a router, below a base path: the browser loads what the links show. */
const withoutRouter = {
  clientFactory: ((url, options) => new Client(url, options)) satisfies ClientFactory,
  resolveHref: (href: string) => `${href}?from=link`,
  rowActions: {
    include: ["open"],
    extra: [{ name: "own", label: "Own", href: (row) => `/orders/${row.id.toFixed()}/edit` }],
  } satisfies RowActionsConfig<{ id: number }>,
};

/** Row actions of the page itself, that the server does not know of: links, a function, and both. */
export default function Page() {
  const loaded = useMe() !== undefined;
  const [said, setSaid] = useState("");
  const extra: LocalRowAction[] = [
    { name: "open", label: "Open", href: edit },
    { name: "ask", label: "Ask and open", href: edit, promptText: "Open $1?" },
    { name: "site", label: "Site", href: (row) => `https://outside.test/${String(row.id)}` },
    { name: "note", label: "Note", onInvoke: (row) => setSaid(`note ${String(row.id)}`) },
    {
      name: "both",
      label: "Both",
      href: edit,
      onInvoke: (row) => setSaid(`both ${String(row.id)}`),
    },
  ];
  const run: LocalRowAction = {
    name: "run",
    label: "Run",
    href: script,
    onInvoke: (row) => setSaid(`run ${String(row.id)}`),
  };
  const scripts: LocalRowAction[] = [
    { name: "script", label: "Script", href: script },
    { name: "ask-script", label: "Ask script", href: script, promptText: "Open $1?" },
    run,
    { name: "note", label: "Note", onInvoke: () => {} },
  ];
  const sides: Record<string, RowActionsConfig> = {
    menu: { include: [], extra },
    button: { include: [], extra: extra.slice(0, 1) },
    scripts: { include: [], extra: scripts },
    "script-button": { include: [], extra: [run] },
  };
  return (
    <div className="flex-1 overflow-y-auto">
      <div className="p-$l flex flex-col gap-$l">
        <div>
          <div className="as-page-eyebrow">atscript-ui demo</div>
          <h1 className="as-page-title">Own actions</h1>
          <p data-testid="said">{said}</p>
        </div>
        {loaded &&
          Object.entries(sides).map(([side, rowActions]) => (
            <section
              key={side}
              data-testid={`actions-${side}`}
              className="flex flex-col gap-$s h-[24em] min-h-0"
            >
              <AsTableRoot
                url="/api/db/tables/customers"
                types={types}
                components={components}
                limit={5}
                rowActions={rowActions}
              >
                <AsTableActions />
                <AsTable className="flex-1 min-h-0" select="multi" rowActionsColumn="last" />
              </AsTableRoot>
            </section>
          ))}
        {loaded && (
          <section data-testid="actions-browser" className="flex flex-col gap-$s h-[24em] min-h-0">
            <AsTableRoot
              {...withoutRouter}
              url="/api/db/tables/orders"
              types={types}
              components={components}
              limit={5}
            >
              <AsTable className="flex-1 min-h-0" rowActionsColumn="last" />
            </AsTableRoot>
          </section>
        )}
      </div>
    </div>
  );
}
