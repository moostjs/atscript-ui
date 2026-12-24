// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createApp, h, shallowRef, type App } from "vue";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import { mockColumn } from "./helpers";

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
      await flushPromises();
      const shown = () => [...element.querySelectorAll<HTMLElement>("tbody tr")];
      const idOf = (row: HTMLElement) => `r${/N(\d+)/.exec(row.textContent!)![1]}`;

      for (const ids of [[3, 4, 5], [4], [5, 4, 3], [0, 1]]) {
        rows.value = some(...ids);
        await flushPromises();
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
          await flushPromises();
          shown()[i]!.querySelector<HTMLElement>("[role=checkbox]")!.click();
          await flushPromises();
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
