import { memo, useState } from "react";
import { flushSync } from "react-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsStatusBadge,
  AsTable,
  AsTableRoot,
  AsWindowTable,
  createDefaultCellTypes,
  useAsCellComponents,
  useAsTableGrid,
  useAsTableLayout,
  useAsTableRows,
  useCellStatus,
  type AsCellComponentProps,
  type AsRow,
  type CellStatusMap,
  type ColumnDef,
  type UseAsTableGridOptions,
} from "../index";
import { click, render, settle } from "./helpers";

const column = (path: string, type = "text", more = {}) =>
  ({ path, label: path, type, sortable: true, filterable: true, ...more }) as unknown as ColumnDef;
const options = ["paid", "overdue"].map((key) => ({ key, value: key, label: key.toUpperCase() }));
const COLUMNS = [
  column("id"),
  column("state", "enum", { options }),
  column("stock", "number"),
  column("tags", "union"),
];
const TYPES = createDefaultCellTypes();
const row = (id: number, more: AsRow = {}): AsRow => ({
  id: `r${id}`,
  state: "paid",
  stock: 50,
  tags: "one",
  ...more,
});
const STATUS: CellStatusMap = {
  state: ({ state }) => (state === "overdue" ? "error" : undefined),
  stock: ({ stock }) => (stock < 10 ? { status: "warning", text: "Running low" } : undefined),
};
const root = (rows: AsRow[]) => ({
  rows,
  columns: COLUMNS,
  types: TYPES,
  rowValueFn: (one: AsRow) => one.id,
});
const at = (container: ParentNode, i: number) =>
  container.querySelectorAll<HTMLElement>("tbody tr")[i]!;
const cellAt = (container: ParentNode, i: number, j: number) =>
  at(container, i).children[j] as HTMLElement;

afterEach(() => vi.restoreAllMocks());

describe.each([
  ["page", (props: UseAsTableGridOptions) => <AsTable {...props} />],
  ["window", (props: UseAsTableGridOptions) => <AsWindowTable {...props} rows={6} />],
] as const)("the status in a %s table", (_, grid) => {
  const show = (rows: AsRow[], props: UseAsTableGridOptions, more = {}) =>
    render(
      <AsTableRoot {...root(rows)} {...more}>
        {grid(props)}
      </AsTableRoot>,
    );

  it("a choice is a badge, a number has colour and icon, others are as before", async () => {
    const rows = [row(0, { state: "overdue", stock: 3 }), row(1)];
    const { container } = await show(rows, { cellStatus: STATUS });
    const badge = cellAt(container, 0, 1).firstElementChild as HTMLElement;
    expect([badge.className, badge.dataset.asStatus]).toEqual(["as-status-badge", "error"]);
    expect(badge.textContent).toBe("OVERDUE");
    expect(badge.querySelector(".as-status-icon")!.getAttribute("aria-hidden")).toBe("true");

    const number = cellAt(container, 0, 2);
    expect(number.className).toBe("as-cell-number as-cell-decimal");
    expect(number.getAttribute("role")).toBe("gridcell");
    expect(number.textContent).toBe("3");
    const low = number.firstElementChild as HTMLElement;
    expect([low.className, low.dataset.asStatus, low.title]).toEqual([
      "as-cell-status",
      "warning",
      "Running low",
    ]);
    expect(low.querySelector("[role=img]")!.getAttribute("aria-label")).toBe("Running low");
    // No answer.
    expect(cellAt(container, 1, 1).innerHTML).toBe("PAID");
    expect(cellAt(container, 1, 2).innerHTML).toBe("50");
  });

  it("without a text the icon beside a number says the name; an empty cell shows the icon alone", async () => {
    const { container } = await show([row(0), row(1, { stock: null, state: null })], {
      cellStatus: { stock: () => "warning", state: () => "error" },
    });
    const said = (i: number, j: number) =>
      cellAt(container, i, j).querySelector(".as-status-icon")!.getAttribute("aria-label");
    expect([said(0, 2), said(1, 2), said(1, 1)]).toEqual(["Warning", "Warning", "Error"]);
    expect(cellAt(container, 1, 1).firstElementChild!.className).toBe("as-cell-status");
  });

  it("a list keeps its chips, an object its button, and a union shows it at a plain value", async () => {
    const rows = [row(0), row(1, { tags: ["a", "b"] }), row(2, { tags: { a: 1 } })];
    const { container } = await show(rows, { cellStatus: { tags: () => "info" } });
    expect(cellAt(container, 0, 3).querySelector("[data-as-status=info]")!.textContent).toBe("one");
    expect(cellAt(container, 1, 3).querySelectorAll(".as-cell-chip")).toHaveLength(2);
    expect(cellAt(container, 2, 3).querySelector("button")).not.toBeNull();
    for (const i of [1, 2]) {
      expect(cellAt(container, i, 3).querySelector("[data-as-status]")).toBeNull();
    }
  });

  it("does not touch a cell of the app, which asks for itself", async () => {
    const Own = ({ row, column, cellProps }: AsCellComponentProps) => (
      <td {...cellProps}>own {useCellStatus(row, column)?.text}</td>
    );
    const cells = {
      state: ({ value }: { value: unknown }) => `cell ${String(value)}`,
    };
    const options = { cellStatus: STATUS, cells };
    const { container } = await show([row(0, { state: "overdue", stock: 3 })], options, {
      types: { ...TYPES, number: Own },
    });
    expect(cellAt(container, 0, 1).textContent).toBe("cell overdue");
    expect(cellAt(container, 0, 2).textContent).toBe("own Running low");
  });

  it("a row says it in `data-as-status`, which `rowAttrs` cannot take", async () => {
    const { container } = await show([row(0), row(1, { stock: 0 }), row(2, { stock: 1 })], {
      rowAttrs: () => ({ title: "mine", "data-as-status": "mine" }),
      rowStatus: ({ stock }) =>
        stock === 0 ? { status: "error", text: "Sold out" } : stock === 1 ? "warning" : undefined,
    });
    const said = (i: number) => [at(container, i).dataset.asStatus, at(container, i).title];
    expect([said(1), said(2)]).toEqual([
      ["error", "Sold out"],
      ["warning", "mine"],
    ]);
    expect(at(container, 0).title).toBe("mine");
  });

  it("comes and goes", async () => {
    let set!: (on: boolean) => void;
    function Page() {
      const [on, setOn] = useState(false);
      set = setOn;
      const good = () => "good" as const;
      const status = { cellStatus: { stock: good }, rowStatus: good };
      return <AsTableRoot {...root([row(0)])}>{grid(on ? status : {})}</AsTableRoot>;
    }
    const { container } = await render(<Page />);
    const counts = [];
    for (const on of [true, false]) {
      flushSync(() => set(on));
      await settle();
      counts.push(container.querySelectorAll("[data-as-status]").length);
    }
    expect(counts).toEqual([2, 0]);
  });
});

describe("how often the functions are asked", () => {
  function setup(cellStatus: CellStatusMap, rowStatus: UseAsTableGridOptions["rowStatus"]) {
    let set!: (rows: AsRow[]) => void;
    function Page() {
      const [rows, setRows] = useState(() => Array.from({ length: 5 }, (_, i) => row(i)));
      set = setRows;
      return (
        <AsTableRoot {...root(rows)}>
          <AsTable select="multi" cellStatus={cellStatus} rowStatus={rowStatus} />
        </AsTableRoot>
      );
    }
    return { page: <Page />, set: (rows: AsRow[]) => flushSync(() => set(rows)) };
  }

  it("each for its own column, and again only for a row that changes", async () => {
    const cellAsked = vi.fn<(row: AsRow) => "good">(() => "good");
    const rowAsked = vi.fn<(row: AsRow) => "info">(() => "info");
    const { page, set } = setup({ stock: cellAsked }, rowAsked);
    const { container } = await render(page);
    const calls = () => [cellAsked, rowAsked].map((fn) => fn.mock.calls.length);
    expect(calls()).toEqual([5, 5]);
    await click(at(container, 1));
    expect(at(container, 1).getAttribute("aria-selected")).toBe("true");
    expect(calls()).toEqual([5, 5]);
    const rows = Array.from({ length: 5 }, (_, i) => row(i));
    set(rows);
    await settle();
    expect(calls()).toEqual([10, 10]);
    set(rows.with(3, row(3, { stock: 7 })));
    await settle();
    expect(cellAsked.mock.calls.slice(10).map(([one]) => one.stock)).toEqual([7]);
    expect(rowAsked.mock.calls.slice(10).map(([one]) => one.stock)).toEqual([7]);
  });

  it("new functions at each render render no cell for the same answers", async () => {
    let again!: () => void;
    const drawn = vi.fn();
    const Own = memo(function Own({ row, column, cellProps }: AsCellComponentProps) {
      drawn();
      return <td {...cellProps}>{useCellStatus(row, column)?.text}</td>;
    });
    const rows = [row(0), row(1)];
    const types = { ...TYPES, number: Own };
    const at0 = root(rows);
    function Page() {
      const [count, setCount] = useState(0);
      again = () => setCount(count + 1);
      return (
        <AsTableRoot {...at0} types={types}>
          <AsTable
            cellStatus={{ stock: () => ({ status: "good", text: "Fine" }) }}
            rowStatus={() => ({ status: "good", text: "Fine" })}
          />
        </AsTableRoot>
      );
    }
    await render(<Page />);
    drawn.mockClear();
    flushSync(again);
    await settle();
    expect(drawn).not.toHaveBeenCalled();
  });
});

it("a table that comes later has the status in its first render, also in a cell of the app", async () => {
  const said: unknown[] = [];
  const Own = ({ row, column, cellProps }: AsCellComponentProps) => {
    const status = useCellStatus(row, column)?.status;
    said.push(status);
    return <td {...cellProps}>{status}</td>;
  };
  let show!: () => void;
  const props = { ...root([row(0, { stock: 3 })]), types: { ...TYPES, number: Own } };
  function Page() {
    const [isOn, setOn] = useState(false);
    show = () => setOn(true);
    return <AsTableRoot {...props}>{isOn && <AsTable cellStatus={STATUS} />}</AsTableRoot>;
  }
  await render(<Page />);
  flushSync(show);
  await settle();
  expect(new Set(said)).toEqual(new Set(["warning"]));
});

it("a table of the app's own markup has it with its grid", async () => {
  function Own() {
    const grid = useAsTableGrid({ cellStatus: STATUS, rowStatus: () => "info" });
    const { columns } = useAsTableLayout(grid);
    const { rows, bodyProps } = useAsTableRows(grid);
    const components = useAsCellComponents(columns, grid);
    return (
      <table>
        <tbody {...bodyProps}>
          {rows.map((view) => (
            <tr key={view.key} {...grid.getRowProps(view)}>
              {columns.map((one) => {
                const Cell = components[one.path]!;
                const value = view.row![one.path];
                return (
                  <Cell key={one.path} row={view.row!} value={value} column={one} cellProps={{}} />
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    );
  }
  const { container } = await render(
    <AsTableRoot {...root([row(0, { state: "overdue", stock: 3 })])}>
      <Own />
    </AsTableRoot>,
  );
  expect(at(container, 0).dataset.asStatus).toBe("info");
  expect(cellAt(container, 0, 1).querySelector(".as-status-badge")!.textContent).toBe("OVERDUE");
  expect(cellAt(container, 0, 2).querySelector("[data-as-status=warning]")).not.toBeNull();
});

describe("<AsStatusBadge>", () => {
  it.each([
    [<AsStatusBadge status="error" children="Overdue" />, "Overdue", "", null],
    [
      <AsStatusBadge status="warning" text="Since Monday" children="Late" />,
      "Late",
      "Since Monday",
      "Since Monday",
    ],
    [<AsStatusBadge status="info" text="New" />, "New", "New", null],
    [<AsStatusBadge status="info" />, "Information", "", null],
  ])(
    "shows its word, else the text, else the name, outside a table: %#",
    async (badge, word, title, said) => {
      const { container } = await render(badge);
      const element = container.querySelector<HTMLElement>(".as-status-badge")!;
      const icon = element.querySelector(".as-status-icon")!;
      expect([element.textContent, element.title]).toEqual([word, title]);
      expect(icon.getAttribute("aria-label")).toBe(said);
      expect(icon.getAttribute("aria-hidden")).toBe(said ? null : "true");
    },
  );
});
