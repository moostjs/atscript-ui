// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, h, shallowRef, type App } from "vue";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import AsTableActions from "../components/as-table-actions.vue";
import AsWindowTable from "../components/as-window-table.vue";
import { mockColumn, rendered } from "./helpers";

// WHY: a row function of the app that threw for one row left the rows of before on the page, in a
// window table in production too, and a double click on them opened the new ones.

type Row = Record<string, unknown>;
const some = (...ids: number[]): Row[] => ids.map((id) => ({ id: `r${id}`, name: `N${id}` }));
/** Not for the row 4. */
const say = (row: Row) => {
  if (row.id === "r4") throw new Error("nothing of r4");
  return `of-${String(row.id)}`;
};

const FUNCTIONS: Record<string, { root?: object; grid?: object }> = {
  rowClass: { grid: { rowClass: say } },
  rowAttrs: { grid: { rowAttrs: (row: Row) => ({ title: say(row) }) } },
  rowSelectable: { grid: { rowSelectable: (row: Row) => !!say(row) } },
  rowValueFn: { root: { rowValueFn: (row: Row) => say(row) && row.id } },
  enabled: {
    root: {
      rowActions: {
        extra: [
          {
            name: "a",
            label: "A",
            href: (row: Row) => `/${String(row.id)}`,
            enabled: (row: Row) => !!say(row),
          },
        ],
      },
    },
    grid: { rowActionsColumn: "last" },
  },
  href: {
    root: {
      rowActions: {
        extra: [{ name: "a", label: "A", href: (row: Row) => `/${say(row).slice(3)}` }],
      },
    },
    grid: { rowActionsColumn: "last" },
  },
};
const CASES = Object.keys(FUNCTIONS).flatMap((name) =>
  (["page", "window"] as const).flatMap((kind) =>
    [false, true].map((hasHandler) => ({ name, kind, hasHandler })),
  ),
);

let app: App | undefined;
let logged: ReturnType<typeof vi.spyOn>;
beforeEach(() => void (logged = vi.spyOn(console, "error").mockImplementation(() => {})));
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("a row function that throws for one row", () => {
  it.each(CASES)(
    "$name, $kind table, errorHandler: $hasHandler",
    async ({ name, kind, hasHandler }) => {
      const { root = {}, grid = {} } = FUNCTIONS[name]!;
      const rows = shallowRef(some(0, 1, 2));
      const opened: unknown[] = [];
      const selected = shallowRef<unknown[]>([]);
      const handler = vi.fn();
      const Grid = (kind === "page" ? AsTable : AsWindowTable) as never;
      app = createApp({
        render: () =>
          h(
            AsTableRoot as never,
            {
              rows: rows.value,
              columns: [mockColumn("name")],
              rowValueFn: (row: Row) => row.id,
              ...root,
              selectedRows: selected.value,
              "onUpdate:selectedRows": (next: unknown[]) => (selected.value = next),
              onMainAction: (row: Row) => opened.push(row.id),
            },
            {
              default: () =>
                h(Grid, { select: "multi", ...grid, ...(kind === "window" && { rows: 4 }) }),
            },
          ),
      });
      if (hasHandler) app.config.errorHandler = handler;
      const element = document.body.appendChild(document.createElement("div"));
      app.mount(element);
      await rendered();
      const shown = () => [...element.querySelectorAll<HTMLElement>("tbody tr")];
      const idOf = (row: HTMLElement) => `r${/N(\d+)/.exec(row.textContent!)![1]}`;

      for (const ids of [[3, 4, 5], [4], [5, 4, 3], [0, 1]]) {
        rows.value = some(...ids);
        await rendered();
        expect(shown().map(idOf)).toEqual(ids.map((id) => `r${id}`));
        for (const [i, id] of ids.entries()) {
          const row = shown()[i]!;
          const isBad = id === 4;
          if (name === "rowClass") expect(row.classList.contains(`of-r${id}`)).toBe(!isBad);
          if (name === "rowAttrs") expect(row.title).toBe(isBad ? "" : `of-r${id}`);
          if (name === "enabled" || name === "href") {
            const link = row.querySelector("a")?.getAttribute("href");
            expect(link).toBe(isBad ? undefined : `/r${id}`);
          }
          row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true }));
          expect(opened.at(-1)).toBe(`r${id}`);
          selected.value = [];
          await rendered();
          shown()[i]!.querySelector<HTMLElement>("[role=checkbox]")!.click();
          await rendered();
          const picked = selected.value.map((one: unknown) => (one as Row).id ?? one);
          expect(picked).toEqual(isBad && name === "rowSelectable" ? [] : [`r${id}`]);
        }
      }
      const heard = hasHandler ? handler : logged;
      expect(heard).toHaveBeenCalledTimes(1);
      expect(String(heard.mock.calls[0]!.find((one: unknown) => one instanceof Error))).toContain(
        "r4",
      );
      expect(hasHandler ? logged : handler).not.toHaveBeenCalled();
    },
  );
});

// WHY: the rows of before stayed on the page.
it("a row for which `sortValue` throws is sorted as one without a value, and errors go to the handler of now", async () => {
  const rows = shallowRef(some(5, 3));
  const direction = shallowRef("asc");
  app = createApp({
    render: () =>
      h(
        AsTableRoot as never,
        {
          rows: rows.value,
          columns: [mockColumn("name")],
          displayColumns: [{ key: "rank", label: "Rank", sortable: "local", sortValue: say }],
          sorters: [{ field: "rank", direction: direction.value }],
        },
        { default: () => h(AsTable as never) },
      ),
  });
  const element = document.body.appendChild(document.createElement("div"));
  app.mount(element);
  await rendered();
  const shown = () =>
    [...element.querySelectorAll("tbody tr")].map((row) => /N\d+/.exec(row.textContent!)![0]);
  expect(shown()).toEqual(["N3", "N5"]);
  // One that the app installs once the table is there, such as an error tracker that loads later.
  const handler = vi.fn();
  app.config.errorHandler = handler;
  rows.value = some(5, 4, 3);
  await rendered();
  expect(shown()).toEqual(["N4", "N3", "N5"]);
  direction.value = "desc";
  await rendered();
  expect(shown()).toEqual(["N5", "N3", "N4"]);
  expect(handler.mock.calls.map(([error, , name]) => [String(error), name])).toEqual([
    ["Error: nothing of r4", "sortValue of a table"],
  ]);
  expect(logged).not.toHaveBeenCalled();
});

describe("a row function that throws after another handler came", () => {
  it.each(["one", "none"])("the errors go to it: %s", async (which) => {
    const [first, last] = [vi.fn(), vi.fn()];
    const rows = shallowRef(some(1));
    app = createApp({
      render: () =>
        h(
          AsTableRoot as never,
          { rows: rows.value, columns: [mockColumn("name")] },
          { default: () => h(AsTable as never, { rowClass: say }) },
        ),
    });
    app.config.errorHandler = first;
    app.mount(document.body.appendChild(document.createElement("div")));
    await rendered();
    app.config.errorHandler = which === "one" ? last : undefined;
    rows.value = some(1, 4);
    await rendered();
    expect(first).not.toHaveBeenCalled();
    expect(which === "one" ? last : logged).toHaveBeenCalledTimes(1);
    expect(which === "one" ? logged : last).not.toHaveBeenCalled();
  });
});

describe("the menu of a row for which a link throws", () => {
  const ran: unknown[] = [];
  const told: unknown[] = [];
  const href = (row: Row) => `/${say(row).slice(3)}`;
  const onInvoke = (row: Row) => void ran.push(row.id);
  const OPEN = { name: "open", label: "Open", href };
  const BOTH = { name: "both", label: "Both", href, onInvoke };
  const RUN = { name: "run", label: "Run", onInvoke };
  const items = () => [...document.querySelectorAll<HTMLElement>("[role=menuitem]")];
  const texts = () =>
    items().map((item) => [item.textContent!.trim(), item.tagName, item.getAttribute("href")]);

  async function mountMenu(where: string, extra: object[]) {
    ran.length = told.length = 0;
    const selected = where === "toolbar" ? ["r4"] : [];
    app = createApp({
      render: () =>
        h(
          AsTableRoot as never,
          {
            rows: some(3, 4),
            columns: [mockColumn("name")],
            rowValueFn: (row: Row) => row.id,
            rowActions: { extra },
            selectedRows: selected,
            onAction: (action: { name: string }) => told.push(action.name),
          },
          () => [
            h(AsTableActions as never),
            h(AsTable as never, { select: "multi", rowActionsColumn: "last" }),
          ],
        ),
    });
    const element = document.body.appendChild(document.createElement("div"));
    app.mount(element);
    await rendered();
    async function open(place = 1) {
      const [first] = element.querySelectorAll<HTMLElement>(".as-table-actions-more");
      const button = [...element.querySelectorAll<HTMLElement>(".as-row-actions-more")][place]!;
      (where === "toolbar" ? first! : button).click();
      await rendered();
    }
    return { element, open };
  }

  it("the row for which it does not throw has all of them", async () => {
    const { open } = await mountMenu("row", [OPEN, BOTH, RUN]);
    await open(0);
    expect(texts()).toEqual([
      ["Open", "A", "/r3"],
      ["Both", "A", "/r3"],
      ["Run", "DIV", null],
    ]);
  });

  describe.each(["row", "toolbar"])("%s", (where) => {
    it("opens, without the action that is nothing but this link", async () => {
      const { element, open } = await mountMenu(where, [OPEN, BOTH, RUN]);
      await open();
      expect(texts()).toEqual([
        ["Both", "DIV", null],
        ["Run", "DIV", null],
      ]);
      expect(element.querySelectorAll("tbody tr")).toHaveLength(2);
      expect(logged).toHaveBeenCalledTimes(1);
    });

    it.each([{}, { ctrlKey: true }, { metaKey: true }])(
      "a click with %o runs the action on this row, and opens no page",
      async (keys) => {
        const { open } = await mountMenu(where, [OPEN, BOTH, RUN]);
        const opened = vi.spyOn(window, "open").mockImplementation(() => null);
        const { href: before } = location;
        await open();
        const [both] = items();
        both!.dispatchEvent(new MouseEvent("auxclick", { bubbles: true, button: 1 }));
        await rendered();
        expect(ran).toEqual([]);
        both!.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, ...keys }));
        both!.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, ...keys }));
        await rendered();
        expect([ran, told]).toEqual([["r4"], ["both"]]);
        expect(opened).not.toHaveBeenCalled();
        expect(location.href).toBe(before);
        expect(logged).toHaveBeenCalledTimes(1);
      },
    );
  });
});
