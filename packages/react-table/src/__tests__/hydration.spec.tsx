import { Suspense, use, type ReactNode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import type { ClientFactory } from "@atscript/ui";
import { afterEach, expect, it, vi } from "vitest";
import {
  AsFilters,
  AsPresetPicker,
  AsPresetsAppProvider,
  AsTable,
  AsTableActions,
  AsTableRoot,
  AsWindowTable,
  useAppPrefs,
  useTable,
  useTableState,
} from "../index";
import { settle } from "./helpers";
import { products, server } from "./server";

// WHY: a <Suspense> boundary hydrates when its code has come, and what it shows has moved on by then:
// the table around it has its rows, the preferences are loaded. React compares the HTML of the server
// with what the first render says.

afterEach(() => vi.restoreAllMocks());

/** Renders on a "server", hydrates, lets the state move on, and then the late boundary. */
async function hydrateLate(page: (wait: () => void) => ReactNode) {
  const errors = vi.spyOn(console, "error");
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(page(() => {}));
  const html = container.innerHTML;
  let arrive!: () => void;
  const code = new Promise<void>((resolve) => (arrive = resolve));
  const recovered: unknown[] = [];
  const root = hydrateRoot(
    container,
    page(() => use(code)),
    { onRecoverableError: (error) => recovered.push(error) },
  );
  await settle();
  await settle();
  arrive();
  await settle();
  await settle();
  expect(recovered).toEqual([]);
  expect(errors).not.toHaveBeenCalled();
  return { container, html, unmount: () => root.unmount() };
}

interface LateProps {
  wait: () => void;
  children: ReactNode;
}
const Late = (props: LateProps) => (
  <Suspense fallback="…">
    <Code {...props} />
  </Suspense>
);
function Code({ wait, children }: LateProps) {
  wait();
  return children;
}

function Total() {
  return (
    <output>{useTableState((state) => `${state.totalCount} ${state.filterFields.join()}`)}</output>
  );
}

it.each([
  ["AsTable", <AsTable key="1" select="multi" rowActionsColumn="last" />],
  ["AsWindowTable", <AsWindowTable key="1" rows={5} select="multi" />],
  [
    "a toolbar",
    <div key="1">
      <AsFilters />
      <AsTableActions />
      <AsPresetPicker />
      <Total />
    </div>,
  ],
])("%s hydrates below a table that has its rows already", async (_, below) => {
  const api = server();
  const { container, unmount } = await hydrateLate((wait) => (
    <AsTableRoot
      url={api.url}
      clientFactory={api.clientFactory}
      limit={3}
      defaultFilterFields={["name"]}
    >
      <Late wait={wait}>{below}</Late>
      <Total />
    </AsTableRoot>
  ));
  expect(container.textContent).toContain("60 name");
  const rows = container.querySelectorAll("tbody tr");
  if (container.querySelector("table")) expect(rows.length).toBeGreaterThan(2);
  unmount();
});

it("a table of rows does too, and what is read with its handle", async () => {
  const columns = [{ path: "name", label: "Name", type: "text" }] as never;
  const rows = products(3);
  function Page({ wait }: { wait: () => void }) {
    const table = useTable({ rows, columns });
    return (
      <>
        <Late wait={wait}>
          <Results table={table} />
        </Late>
        <AsTableRoot table={table}>
          <Late wait={wait}>
            <AsTable rowClass={(row) => `is-${String(row.id)}`} />
          </Late>
        </AsTableRoot>
      </>
    );
  }
  const { container, unmount } = await hydrateLate((wait) => <Page wait={wait} />);
  expect(container.querySelectorAll("tbody tr[class*=is-p]")).toHaveLength(3);
  expect(container.querySelector("output")!.textContent).toBe("3");
  unmount();
});

function Results({ table }: { table: ReturnType<typeof useTable> }) {
  return <output>{useTableState((state) => state.results.length, table)}</output>;
}

it("the preferences of the user, which another component has loaded", async () => {
  const query = vi.fn(async () => [
    { id: "1", type: "appConf", user: "u", app: "late", data: { appearance: "dark" } },
  ]);
  const clientFactory = (() => ({ query, meta: async () => ({}) })) as unknown as ClientFactory;
  function Appearance() {
    const { prefs, loading } = useAppPrefs({ url: "/presets-late", clientFactory, cache: false });
    return <output>{`${prefs.appearance ?? "none"} ${loading}`}</output>;
  }
  const { container, html, unmount } = await hydrateLate((wait) => (
    <AsPresetsAppProvider app="late">
      <Appearance />
      <Late wait={wait}>
        <Appearance />
      </Late>
    </AsPresetsAppProvider>
  ));
  expect(html).toContain("none false");
  expect([...container.querySelectorAll("output")].map((one) => one.textContent)).toEqual([
    "dark false",
    "dark false",
  ]);
  unmount();
});
