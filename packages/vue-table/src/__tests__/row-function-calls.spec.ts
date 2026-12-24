// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { createApp, h, shallowRef, toRaw, type App } from "vue";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import { mockColumn } from "./helpers";

// WHY: an app may write a function of a row as a method, `enabled(row) { return this.only… }`. Taken
// out of its action it threw for every row, and the action was gone. So it is held here how each
// function is called: with which `this` and arguments, and how often.

type Row = Record<string, unknown>;
const some = (...ids: number[]): Row[] => ids.map((id) => ({ id: `r${id}`, name: `N${id}` }));

let app: App | undefined;
afterEach(() => {
  app?.unmount();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

async function mount(Grid: object, root: () => object, grid: object) {
  app = createApp({
    render: () =>
      h(AsTableRoot as never, { columns: [mockColumn("name")], ...root() }, () =>
        h(Grid as never, { select: "multi", rowActionsColumn: "last", ...grid }),
      ),
  });
  const element = document.body.appendChild(document.createElement("div"));
  app.mount(element);
  await flushPromises();
  return element;
}

/** Each call as `function of its this: arguments`. */
const HOOKS = "{ rowAttrs, rowClass }";
const CONTEXT = "{ id, name }, { index, selected }";
const asked = (times: number) => ({
  "enabled of the action: { id, name }": times,
  "href of the action: { id, name }": times,
  ...hooksAsked(times),
});
const hooksAsked = (times: number) => ({
  [`rowAttrs of ${HOOKS}: ${CONTEXT}`]: times,
  [`rowClass of ${HOOKS}: ${CONTEXT}`]: times,
});
const selectable = (times: number) => ({ [`rowSelectable of -: ${CONTEXT}`]: times });
const valued = (by: string, times: number) => ({ [`rowValueFn of ${by}: { id, name }`]: times });

const PAGE = {
  mount: { ...asked(3), ...selectable(6), ...valued("-", 3), ...valued("the props", 3) },
  change: { ...asked(3), ...selectable(3), ...valued("the props", 3) },
  select: { ...selectable(4), ...valued("-", 4), ...valued("the props", 3) },
  rows: {
    ...asked(2),
    ...selectable(4),
    ...valued("-", 2),
    ...valued("the state", 2),
    ...valued("the props", 2),
  },
};
const WINDOW: typeof PAGE = {
  mount: { ...asked(3), ...selectable(6), ...valued("-", 6) },
  change: { ...asked(3), ...selectable(3), ...valued("-", 3) },
  select: { ...hooksAsked(3), ...selectable(4), ...valued("-", 4) },
  rows: { ...asked(2), ...selectable(4), ...valued("-", 4), ...valued("the state", 2) },
};

describe.each([
  ["page", AsTable, {}, PAGE],
  ["window", AsWindowTable, { rows: 4 }, WINDOW],
])("the functions of a row in a %s table", (_, Grid, size, expected) => {
  it("get their `this` and their arguments, and are called as often as there is something new", async () => {
    const calls = new Map<string, number>();
    const kindOf = (value: unknown) => {
      if (value === undefined) return "-";
      if (toRaw(value) === action) return "the action";
      const keys = Object.keys(value as object);
      if (keys.length < 5) return `{ ${keys.toSorted().join(", ")} }`;
      return keys.includes("rowActionsPolicy") ? "the state" : "the props";
    };
    function told<R>(name: string, say: (row: Row) => R) {
      return function (this: unknown, ...args: unknown[]): R {
        const call = `${name} of ${kindOf(this)}: ${args.map(kindOf).join(", ")}`;
        calls.set(call, (calls.get(call) ?? 0) + 1);
        return say(args[0] as Row);
      };
    }
    const tint = shallowRef("a");
    const action = {
      name: "x",
      label: "X",
      href: told("href", (row) => `/${tint.value}/${String(row.id)}`),
      enabled: told("enabled", () => true),
    };
    const rowValueFn = told("rowValueFn", (row) => row.id);
    const rowActions = { extra: [action] };
    const rows = shallowRef(some(0, 1, 2));
    const element = await mount(Grid, () => ({ rows: rows.value, rowValueFn, rowActions }), {
      ...size,
      rowClass: told("rowClass", (row) => `${tint.value}-${String(row.id)}`),
      rowAttrs: told("rowAttrs", () => ({ title: tint.value })),
      rowSelectable: told("rowSelectable", () => true),
    });
    const heard = () => {
      const all = Object.fromEntries(calls);
      calls.clear();
      return all;
    };
    expect(heard()).toEqual(expected.mount);
    tint.value = "b";
    await flushPromises();
    expect(heard()).toEqual(expected.change);
    element.querySelector<HTMLElement>("tbody [role=checkbox]")!.click();
    await flushPromises();
    expect(heard()).toEqual(expected.select);
    rows.value = some(2, 5);
    await flushPromises();
    expect(heard()).toEqual(expected.rows);
  });

  it("may be methods of their action", async () => {
    const ran: unknown[] = [];
    const extra = [
      {
        name: "x",
        label: "X",
        only: ["r1"],
        enabled(row: Row) {
          return this.only.includes(row.id as string);
        },
        href(row: Row) {
          return `/${this.name}/${String(row.id)}`;
        },
      },
      {
        name: "y",
        label: "Y",
        only: ["r0"],
        enabled(row: Row) {
          return this.only.includes(row.id as string);
        },
        onInvoke(row: Row) {
          ran.push([this.name, row.id]);
        },
      },
    ];
    const element = await mount(
      Grid,
      () => ({ rows: some(0, 1, 2), rowValueFn: (row: Row) => row.id, rowActions: { extra } }),
      size,
    );
    const shown = [...element.querySelectorAll("tbody tr")];
    expect(shown.map((row) => row.querySelector("a")?.getAttribute("href"))).toEqual([
      undefined,
      "/x/r1",
      undefined,
    ]);
    shown[0]!.querySelector<HTMLElement>("button")!.click();
    await flushPromises();
    expect(ran).toEqual([["y", "r0"]]);
  });
});
