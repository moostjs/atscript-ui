import { useMemo } from "react";
import type { ClientFactory, ColumnDef } from "@atscript/ui";
import { expect, it, vi } from "vitest";
import {
  AsCellLocaleProvider,
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  defineCells,
  useAppPrefs,
  useCellLocale,
  useTable,
  useTableExport,
  type AsTableHandle,
  type UseTableOptions,
} from "../index";
import { Maker, type Product } from "./fixtures/products.as";
import { click, render, settle } from "./helpers";
import { products, server } from "./server";

const types = createDefaultCellTypes();

async function table(options: UseTableOptions = {}) {
  const api = server();
  let handle!: AsTableHandle;
  function Page() {
    const own = useTable({ url: api.url, clientFactory: api.clientFactory, limit: 5, ...options });
    handle = own;
    return (
      <AsTableRoot table={own} types={types}>
        <AsTable />
      </AsTableRoot>
    );
  }
  const { container } = await render(<Page />);
  const header = (path: string) => {
    const th = container.querySelector<HTMLElement>(`th[data-column-path="${path}"]`)!;
    const left = [...th.parentElement!.children].indexOf(th) * 100;
    th.getBoundingClientRect = () => ({ left, width: 100, right: left + 100 }) as DOMRect;
    return th;
  };
  return { container, handle, header };
}

function send(target: Element, type: string, init: object = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true });
  const dataTransfer = { setData() {}, getData: () => "" };
  target.dispatchEvent(Object.assign(event, { pointerId: 1, dataTransfer }, init));
}

it("a header is dragged to another place", async () => {
  const { handle, header } = await table();
  const before = handle.getState().columnNames;
  expect(before).toEqual(["name", "price", "status", "tags"]);
  send(header("name"), "dragstart");
  send(header("status"), "dragover", { clientX: 280 });
  await settle();
  expect(header("name").className).toContain("as-th-dragging");
  expect(header("status").className).toContain("as-th-drop-indicator-after");
  send(header("status"), "drop", { clientX: 280 });
  send(header("name"), "dragend");
  await settle();
  expect(handle.getState().columnNames).toEqual(["price", "status", "name", "tags"]);
  expect(header("name").className).not.toContain("as-th-dragging");
});

it("a handle in the header makes its column wider, and a double click as wide as its cells", async () => {
  const { container, handle, header } = await table();
  const grip = header("price").querySelector(".as-th-resize-handle")!;
  Object.assign(grip, { setPointerCapture() {}, releasePointerCapture() {} });
  const width = () => handle.getState().columnWidths.price!;
  send(grip, "pointerdown", { clientX: 200, button: 0 });
  send(grip, "pointermove", { clientX: 250 });
  send(grip, "pointerup");
  await settle();
  expect(width().w).toBe("150px");
  expect(container.querySelector<HTMLElement>("col[data-column-path=price]")!.style.width).toBe(
    "150px",
  );
  send(grip, "dblclick");
  await settle();
  const fitted = width().w;
  expect(fitted).not.toBe("150px");
  handle.resetColumnWidth("price");
  await settle();
  await click(header("price").querySelector(".as-th-btn"));
  await click(
    [...document.querySelectorAll("[role=menuitem]")].find((item) =>
      item.textContent.startsWith("Fit width"),
    ),
  );
  expect(width().w).toBe(fitted);
});

const column = (path: string, more: Partial<ColumnDef> = {}): ColumnDef => ({
  path,
  label: path,
  type: "text",
  sortable: true,
  filterable: true,
  nullable: false,
  order: 0,
  ...more,
});

it("a code shows its text when the dictionary has come, and only that cell changes", async () => {
  let answer!: (rows: unknown[]) => void;
  const makers = server([], [], Maker as never);
  const query = vi.fn(() => new Promise((resolve) => (answer = resolve)));
  const clientFactory = ((url: string) => ({
    ...(makers.clientFactory(url) as object),
    query,
  })) as unknown as ClientFactory;
  const columns = [
    column("name"),
    column("maker", {
      type: "ref",
      valueHelpInfo: { url: makers.url, targetField: "id" },
    }),
  ];
  const rows = [
    { name: "Bolt", maker: "p1" },
    { name: "Nut", maker: "p2" },
  ];
  const { container } = await render(
    <AsTableRoot rows={rows} columns={columns} clientFactory={clientFactory} types={types}>
      <AsTable />
    </AsTableRoot>,
  );
  const cells = () => [...container.querySelectorAll("tbody td:not(.as-td-filler)")];
  const before = cells();
  expect(before.map((td) => td.textContent)).toEqual(["Bolt", "p1", "Nut", "p2"]);
  await vi.waitFor(() => expect(query).toHaveBeenCalledTimes(1));
  answer([
    { id: "p1", name: "Acme" },
    { id: "p2", name: "Initech" },
  ]);
  await vi.waitFor(() => expect(cells()[1]!.textContent).toContain("Acme"));
  expect(cells()[3]!.textContent).toContain("Initech");
  expect(cells()).toEqual(before);
});

it("cells of single columns get typed values, and read the cell locale around the table", async () => {
  const api = server();
  const cells = defineCells<typeof Product>({
    price: ({ value, row }) => <b>{`${value.toFixed(1)} ${row.name.toUpperCase()}`}</b>,
    // @ts-expect-error -- no such column
    colour: () => null,
  });
  const page = (locale: string) => (
    <AsCellLocaleProvider locale={locale}>
      <AsTableRoot
        rows={[{ name: "Bolt", price: 1, made: "2026-03-04" }]}
        columns={[column("price"), column("made", { type: "date" })]}
        clientFactory={api.clientFactory}
        types={types}
      >
        <AsTable cells={cells} />
      </AsTableRoot>
    </AsCellLocaleProvider>
  );
  const { container, rerender } = await render(page("en"));
  const text = () =>
    [...container.querySelectorAll("tbody td:not(.as-td-filler)")].map((td) => td.textContent);
  expect(text()).toEqual(["1.0 BOLT", "Mar 04, 2026"]);
  await rerender(page("de"));
  expect(text()).toEqual(["1.0 BOLT", "04. März 2026"]);
});

it("a cell reads the locale and the time zone around the table, or the table's own zone", async () => {
  function Where() {
    const { locale, timeZone } = useCellLocale();
    return `${locale} ${timeZone}`;
  }
  const page = (timeZone?: string) => (
    <AsCellLocaleProvider locale="de" timeZone="Asia/Tokyo">
      <AsTableRoot
        rows={[{ name: "Bolt", made: "2026-03-04T20:00:00.000Z" }]}
        columns={[column("name"), column("made", { type: "date" })]}
        timeZone={timeZone}
        types={types}
      >
        <AsTable cells={{ name: () => <Where /> }} />
      </AsTableRoot>
    </AsCellLocaleProvider>
  );
  const { container, rerender } = await render(page());
  const text = () =>
    [...container.querySelectorAll("tbody td:not(.as-td-filler)")].map((td) => td.textContent);
  expect(text()).toEqual(["de Asia/Tokyo", "05. März 2026"]);
  await rerender(page("America/New_York"));
  expect(text()).toEqual(["de America/New_York", "04. März 2026"]);
});

it("exports the rows of all pages, as they are filtered and sorted", async () => {
  const api = server(products(12));
  let csv = "";
  function Export() {
    const { exportRows, exporting } = useTableExport();
    const run = async () => {
      const result = await exportRows({ format: "csv" });
      if (result.format === "csv") csv = result.csv;
    };
    return <button type="button" disabled={exporting} onClick={() => void run()} />;
  }
  const { container } = await render(
    <AsTableRoot url={api.url} clientFactory={api.clientFactory} limit={5}>
      <Export />
    </AsTableRoot>,
  );
  await click(container.querySelector("button"));
  await vi.waitFor(() => expect(csv).not.toBe(""));
  expect(csv.trim().split(/\r?\n/)).toHaveLength(13);
  expect(csv).toContain("On sale");
});

it("components that read the same preferences share them", async () => {
  localStorage.clear();
  const rows: unknown[] = [];
  const query = vi.fn(async () => rows);
  const insert = vi.fn(async () => ({ insertedId: "1" }));
  const clientFactory = (() => ({ query, insert })) as unknown as ClientFactory;
  function Density({ name }: { name: string }) {
    const options = useMemo(() => ({ url: "/db/prefs", app: "prefs-spec", clientFactory }), []);
    const { prefs, save } = useAppPrefs(options);
    return (
      <button type="button" id={name} onClick={() => void save({ density: "compact" })}>
        {prefs.density ?? "none"}
      </button>
    );
  }
  const { container } = await render(
    <>
      <Density name="a" />
      <Density name="b" />
    </>,
  );
  expect(query).toHaveBeenCalledTimes(1);
  await click(container.querySelector("#a"));
  expect(container.textContent).toBe("compactcompact");
  expect(insert).toHaveBeenCalledTimes(1);
});

it("a column of numbers has its name on the right, as its numbers", async () => {
  const { header } = await table();
  const isRight = (path: string) =>
    header(path).querySelector("button")!.classList.contains("as-th-btn-number");
  expect([isRight("price"), isRight("name")]).toEqual([true, false]);
});
