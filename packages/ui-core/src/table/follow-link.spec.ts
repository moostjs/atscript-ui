import { Client, type ClientLike, type TDbActionInfo } from "@atscript/db-client";
import { resetDefaultClientFactory, setDefaultClientFactory } from "@atscript/ui";
import type { LocalRowAction, TTableActionInfo } from "@atscript/ui-table";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mockColumn, mockTableDef, startCore, startStaticCore } from "../__tests__/table-helpers";
import { createActionsToolbar } from "./actions-toolbar";
import { actionMenuItems } from "./resolve-row-actions";
import { createRowActions } from "./row-actions";
import type { ActionResult } from "./types";

type Row = Record<string, unknown>;
const row: Row = { id: 7 };

afterEach(() => {
  resetDefaultClientFactory();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Where the browser is sent. */
function browser() {
  const assign = vi.fn();
  vi.stubGlobal("location", { assign });
  return assign;
}

/** The real client: only it knows the app's `navigate` hook. */
function table(
  navigate?: (to: string) => void | Promise<void>,
  client?: ClientLike,
  resolveHref?: (to: string) => string,
) {
  const navigateAction: TDbActionInfo = {
    name: "go",
    label: "Go",
    level: "row",
    processor: "navigate",
    value: "/go/$1",
  };
  const actions = [navigateAction];
  const real = new Client("/db/links", {
    metaStore: false,
    navigate,
    fetch: (async () => Response.json({ actions, preferredId: ["id"] })) as never,
  });
  const onResolved =
    vi.fn<(action: TTableActionInfo, ids: unknown[], result: ActionResult) => void>();
  const { state, internals } = startCore({
    client: (client ?? real) as Client,
    query: { queryOnMount: false },
    actions: { refreshOnAction: () => true, onResolved, resolveHref },
  });
  internals.init(mockTableDef([mockColumn("id")]));
  /** Runs a link as a click does: the server's with this value, or the app's. */
  const run = async (kind: string, to: string) => {
    if (kind === "server") {
      navigateAction.value = to;
      return state.actions.trigger({ ...navigateAction }, { row });
    }
    state.rowActions.value = { extra: [{ name: "own", label: "Own", href: () => to }] };
    return state.actions.trigger(state.rowActionsPolicy.value.extra(row)[0]!, { row });
  };
  return { state, run, onResolved };
}

describe.each(["server", "own"])("a link of the %s: where a plain click goes", (kind) => {
  it("a path: to the app's `navigate`, without the base path of the link", async () => {
    const assign = browser();
    const went = vi.fn();
    const { run, onResolved } = table(went, undefined, (to) => `/crm${to}`);
    expect(await run(kind, "/orders/7?tab=1#a")).toEqual({ ok: true, kind: "navigate" });
    expect(went.mock.calls).toEqual([["/orders/7?tab=1#a"]]);
    expect(assign).not.toHaveBeenCalled();
    expect(onResolved).toHaveBeenCalledOnce();
  });

  it("without a `navigate` the browser loads it", async () => {
    const assign = browser();
    expect(await table().run(kind, "/orders/7")).toEqual({ ok: true, kind: "navigate" });
    expect(assign.mock.calls).toEqual([["/orders/7"]]);
  });

  // WHY: a click with Ctrl, which is the browser's, opened another page.
  it("without a `navigate` the browser loads what the link shows", async () => {
    const assign = browser();
    const { run } = table(undefined, undefined, (href) => `/crm${href}`);
    expect(await run(kind, "/orders/7")).toEqual({ ok: true, kind: "navigate" });
    expect(assign.mock.calls).toEqual([["/crm/orders/7"]]);
  });

  it.each(["https://example.com/7", "//example.com/7", "mailto:a@example.com"])(
    "%s is no path of the app: `resolveHref` is not asked",
    async (to) => {
      const assign = browser();
      const resolveHref = vi.fn((href: string) => `/crm/${href}`);
      const { state, run } = table(undefined, undefined, resolveHref);
      await run(kind, to);
      expect(assign.mock.calls).toEqual([[to]]);
      const go = { name: "go", label: "Go", level: "row", processor: "navigate", value: to };
      expect(state.actions.href(go as TTableActionInfo, { row })).toBe(to);
      expect(resolveHref).not.toHaveBeenCalled();
    },
  );

  it("a `resolveHref` that throws is the action's error, unless `navigate` goes there", async () => {
    const assign = browser();
    const went = vi.fn();
    const failed = new Error("no base path");
    const resolveHref = () => {
      throw failed;
    };
    const result = await table(undefined, undefined, resolveHref).run(kind, "/orders/7");
    expect(result).toEqual({ ok: false, kind: "error", error: failed });
    expect(assign).not.toHaveBeenCalled();
    await table(went, undefined, resolveHref).run(kind, "/orders/7");
    expect(went.mock.calls).toEqual([["/orders/7"]]);
  });

  it.each(["https://example.com/7", "//example.com/7", "mailto:a@example.com", "tel:123"])(
    "%s: to the browser, a router has no such page",
    async (to) => {
      const assign = browser();
      const went = vi.fn();
      expect(await table(went).run(kind, to)).toMatchObject({ kind: "navigate" });
      expect(assign.mock.calls).toEqual([[to]]);
      expect(went).not.toHaveBeenCalled();
    },
  );

  it.each(["javascript:alert(1)", " JavaScript:alert(1)", "java\nscript:alert(1)"])(
    "%j is refused",
    async (to) => {
      const assign = browser();
      const went = vi.fn();
      const result = await table(went).run(kind, to);
      expect(result).toMatchObject({ ok: false, kind: "error" });
      expect((result as { error: Error }).error.message).toContain("it is a script");
      expect(went).not.toHaveBeenCalled();
      expect(assign).not.toHaveBeenCalled();
    },
  );

  it("a `navigate` that fails is the action's error", async () => {
    const failed = new Error("no such route");
    const { run } = table(() => Promise.reject(failed));
    expect(await run(kind, "/nowhere")).toEqual({ ok: false, kind: "error", error: failed });
  });
});

describe("a link of the app", () => {
  it("in a table of the app's own rows goes the way of the app-wide client", async () => {
    const went = vi.fn();
    setDefaultClientFactory((url, options) => new Client(url, { ...options, navigate: went }));
    const state = startStaticCore({ rows: [row], columns: [mockColumn("id")] });
    state.rowActions.value = {
      extra: [{ name: "own", label: "Own", href: (one) => `/people/${String(one.id)}` }],
    };
    const [action] = state.rowActionsPolicy.value.extra(row);
    expect(await state.actions.trigger(action!, { row })).toMatchObject({ kind: "navigate" });
    expect(went.mock.calls).toEqual([["/people/7"]]);
  });

  it.each([
    [undefined, "/orders/7"],
    [(to: string) => `/crm${to}`, "/crm/orders/7"],
  ])("with a client that is no `Client`: the browser loads it (%o)", async (resolveHref, to) => {
    const assign = browser();
    const action = vi.fn();
    const other = { action, meta: vi.fn() } as unknown as ClientLike;
    const { run } = table(undefined, other, resolveHref);
    expect(await run("own", "/orders/7")).toMatchObject({ kind: "navigate" });
    expect(assign.mock.calls).toEqual([[to]]);
    expect(action).not.toHaveBeenCalled();
    // A `navigate` action of the server is its own to run: it may have a router.
    await run("server", "/orders/7");
    expect(action).toHaveBeenCalledExactlyOnceWith("go", { id: 7 });
    expect(assign).toHaveBeenCalledOnce();
  });

  it("without its row, or with a throwing `href`, is an error and goes nowhere", async () => {
    const went = vi.fn();
    const { state } = table(went);
    const failed = new Error("no page");
    const href = (one: Row) => {
      if (one.id !== 7) throw failed;
      return "/7";
    };
    state.rowActions.value = { extra: [{ name: "own", label: "Own", href }] };
    const [action] = state.rowActionsPolicy.value.extra(row);
    expect(await state.actions.invoke(action!, { id: 7 })).toMatchObject({ ok: false });
    const thrown = await state.actions.invoke(action!, { id: 1 }, { row: { id: 1 } });
    expect(thrown).toEqual({ ok: false, kind: "error", error: failed });
    expect(went).not.toHaveBeenCalled();
  });

  // WHY: it was offered, and did nothing.
  it.each(["", "javascript:void(0)"])(
    "whose `href` is %j is not offered, unless it is a function, too, or disabled",
    (to) => {
      const { state } = table();
      const offered = (action: Partial<LocalRowAction>) => {
        state.rowActions.value = {
          extra: [{ name: "own", label: "Own", href: () => to, ...action }],
        };
        const { view, hrefFor } = createRowActions(state, {
          row: () => row,
          pk: () => undefined,
          actions: () => undefined,
          onRowChange: () => {},
        });
        state.windowCache.value = new Map([[0, row]]);
        state.selectedRows.value = [row];
        const { resolved } = createActionsToolbar(state, {
          level: () => "auto",
          t: (code) => code,
        });
        const group = state.rowActionsPolicy.value.extra(row);
        return [
          view.value.single?.name,
          resolved.value.defaultAction?.name,
          ...actionMenuItems(state, [group], hrefFor)
            .flat()
            .map(({ action: { name } }) => name),
        ];
      };
      expect(offered({})).toEqual([undefined, undefined]);
      expect(offered({ onInvoke: () => {} })).toEqual(["own", "own", "own"]);
      expect(offered({ enabled: () => "Closed" })).toEqual(["own", "own", "own"]);
    },
  );

  it("a menu of which nothing would be left is not offered either", () => {
    const { state } = table();
    const link = (name: string, to = ""): LocalRowAction => ({ name, label: name, href: () => to });
    const offered = (extra: LocalRowAction[], isDefault = false) => {
      state.rowActions.value = { extra };
      const go = { name: "go", label: "Go", level: "row", processor: "backend", value: "/go" };
      const row1 = isDefault ? [{ ...go, default: true } as TDbActionInfo] : [];
      state.tableDef.value = {
        ...mockTableDef([mockColumn("id")]),
        actions: { table: [], row: row1, rows: [], default: { row: row1[0] } },
      } as never;
      const { view } = createRowActions(state, {
        row: () => row,
        pk: () => undefined,
        actions: () => undefined,
        onRowChange: () => {},
      });
      state.windowCache.value = new Map([[0, row]]);
      state.selectedRows.value = [row];
      const { resolved } = createActionsToolbar(state, { level: () => "auto", t: (code) => code });
      return [view.value.total, resolved.value.otherActions.length];
    };
    expect(offered([link("a"), link("b")])).toEqual([0, 0]);
    expect(offered([link("a"), link("b", "/b")])).toEqual([2, 2]);
    // The toolbar has the default action beside its menu, the row has it in the menu.
    expect(offered([link("a")], true)).toEqual([2, 0]);
  });
});

// WHY: a click with Ctrl or Cmd is the browser's, and it ran the script.
describe("an address that is a script is no link", () => {
  const SCRIPTS = ["javascript:alert(1)", "  JAVASCRIPT:alert(1)", "JaVa\nscript:alert(1)"];

  it.each(SCRIPTS)("%j", async (script) => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null);
    const go = { name: "go", label: "Go", level: "row", processor: "navigate", value: script };
    const own = (href: string, promptText?: string) => {
      const extra = [{ name: "own", label: "Own", href: () => href, promptText }];
      state.rowActions.value = { extra };
      return state.rowActionsPolicy.value.extra(row)[0]!;
    };
    const { state } = table();
    expect(state.actions.href(go as TTableActionInfo, { row })).toBeUndefined();
    expect(state.actions.href(own(script), { row })).toBeUndefined();
    expect(state.actions.href(own("/7"), { row })).toBe("/7");
    await state.actions.trigger(own(script), { row, newTab: true });
    expect(opened).not.toHaveBeenCalled();

    // Also when only one of the two is, what `href` says and what `resolveHref` makes of it.
    const toPath = table(undefined, undefined, () => "/safe").state;
    expect(toPath.actions.href(go as TTableActionInfo, { row })).toBeUndefined();
    const toScript = table(undefined, undefined, () => script).state;
    expect(toScript.actions.href({ ...go, value: "/7" } as never, { row })).toBeUndefined();
  });

  it.each(["server", "own"])("a `resolveHref` that makes one of a path: %s", async (kind) => {
    const assign = browser();
    const { run } = table(undefined, undefined, () => "java\nscript:alert(1)");
    expect(await run(kind, "/orders/7")).toMatchObject({ ok: false, kind: "error" });
    expect(assign).not.toHaveBeenCalled();
  });
});
