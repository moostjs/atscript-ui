import { describe, expect, it, vi } from "vitest";
import type { Client, TDbActionInfo } from "@atscript/db-client";
import { mockColumn, mockTableDef, startCore } from "../__tests__/table-helpers";
import type { RowActionsConfig } from "@atscript/ui-table";

interface StartOpts {
  rowActions?: TDbActionInfo[];
  defaultRow?: TDbActionInfo;
  actionImpl?: () => Promise<unknown>;
  /** The seeded active row (default `{ id: "user-1" }`). */
  row?: Record<string, unknown>;
  /** The root's `:row-actions` policy. */
  policy?: RowActionsConfig;
}

function startState(opts: StartOpts = {}) {
  const actionFn = vi.fn(opts.actionImpl ?? (async () => ({ ok: true })));
  const removeFn = vi.fn(async () => ({ deletedCount: 1 }));
  const client = {
    meta: () => Promise.resolve({} as never),
    pages: () => Promise.resolve({ data: [], count: 0, page: 1, itemsPerPage: 50, pages: 1 }),
    action: actionFn,
    remove: removeFn,
  } as unknown as Client;

  const { state, internals } = startCore({
    client,
    query: { queryOnMount: false },
  });
  const def = mockTableDef([mockColumn("id"), mockColumn("name")]);
  if (opts.rowActions) {
    def.actions = {
      ...def.actions,
      row: opts.rowActions,
      default: { ...def.actions.default, row: opts.defaultRow },
    };
  }
  internals.init(def);
  state.rowActions.value = opts.policy;
  // Seed a row at index 0 so getActiveRow() returns it.
  const row = opts.row ?? { id: "user-1" };
  state.windowCache.value = new Map([[0, row]]);
  state.results.value = [row];
  state.totalCount.value = 1;
  return { state, actionFn, removeFn };
}

const block: TDbActionInfo = {
  name: "block",
  label: "Block",
  level: "row",
  processor: "backend",
  value: "/users/actions/block",
};

describe("main-action fallback", () => {
  it("invokes default row action when no listener is registered", async () => {
    const { state, actionFn } = startState({
      rowActions: [{ ...block, default: true }],
      defaultRow: { ...block, default: true },
    });
    state.setActive(0);
    state.requestMainAction(new KeyboardEvent("keydown"));
    await Promise.resolve();
    await Promise.resolve();
    expect(actionFn).toHaveBeenCalledWith("block", { id: "user-1" }, undefined);
  });

  it("registered listener wins over fallback", async () => {
    const { state, actionFn } = startState({
      rowActions: [{ ...block, default: true }],
      defaultRow: { ...block, default: true },
    });
    const listener = vi.fn();
    state.registerMainActionListener(listener);
    state.setActive(0);
    const ev = new KeyboardEvent("keydown");
    state.requestMainAction(ev);
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
    expect(actionFn).not.toHaveBeenCalled();
  });

  it("no-op when neither listener nor default action present", async () => {
    const { state, actionFn } = startState();
    state.setActive(0);
    state.requestMainAction(new KeyboardEvent("keydown"));
    await Promise.resolve();
    expect(actionFn).not.toHaveBeenCalled();
  });

  it("Enter key (handleNavKey) routes through requestMainAction → fallback", async () => {
    const { state, actionFn } = startState({
      rowActions: [{ ...block, default: true }],
      defaultRow: { ...block, default: true },
    });
    state.setActive(0);
    const ev = new KeyboardEvent("keydown", { key: "Enter", cancelable: true });
    state.handleNavKey(ev);
    await Promise.resolve();
    await Promise.resolve();
    expect(actionFn).toHaveBeenCalledWith("block", { id: "user-1" }, undefined);
  });

  it("requestMainAction with no active row is a no-op even with default", async () => {
    const { state, actionFn } = startState({
      rowActions: [{ ...block, default: true }],
      defaultRow: { ...block, default: true },
    });
    state.requestMainAction(new KeyboardEvent("keydown"));
    await Promise.resolve();
    expect(actionFn).not.toHaveBeenCalled();
  });

  it("event reference is forwarded to invoke (and emits)", async () => {
    const { state } = startState({
      rowActions: [{ ...block, default: true }],
      defaultRow: { ...block, default: true },
    });
    state.setActive(0);
    const ev = new MouseEvent("click");
    state.requestMainAction(ev);
    await Promise.resolve();
    await Promise.resolve();
    // The fallback path goes through actions.invoke, which records lastResult.
    expect(state.actions.lastResult.value.has("block")).toBe(true);
  });

  it("invoke() short-circuits for getActivePk on no-pk tables", async () => {
    const { state, actionFn } = startState({
      rowActions: [{ ...block, default: true }],
      defaultRow: { ...block, default: true },
    });
    // Replace tableDef so primaryKeys + preferredId are empty (simulating
    // a no-identifier table — both clear, since `preferredId` defaults to
    // `primaryKeys` only when undefined on the wire, not when explicitly
    // emptied).
    const def = state.tableDef.value!;
    state.tableDef.value = { ...def, primaryKeys: [], preferredId: [], identifierFields: [] };
    state.setActive(0);
    state.requestMainAction(new KeyboardEvent("keydown"));
    await Promise.resolve();
    await Promise.resolve();
    expect(actionFn).toHaveBeenCalledWith("block", undefined, undefined);
  });

  describe("resolves the row's default through the per-row pipeline", () => {
    const def = { ...block, default: true };

    async function fire(
      row: Record<string, unknown>,
      how: "request" | "enter" = "request",
      action: TDbActionInfo = def,
      policy?: RowActionsConfig,
    ) {
      const mounted = startState({ rowActions: [action], defaultRow: action, row, policy });
      mounted.state.setActive(0);
      if (how === "enter") {
        mounted.state.handleNavKey(
          new KeyboardEvent("keydown", { key: "Enter", cancelable: true }),
        );
      } else {
        mounted.state.requestMainAction(new MouseEvent("dblclick"));
      }
      await Promise.resolve();
      await Promise.resolve();
      return mounted;
    }

    it("fires when the row allows the default", async () => {
      const { actionFn } = await fire({ id: "user-1", $actions: ["block"] });
      expect(actionFn).toHaveBeenCalledWith("block", { id: "user-1" }, undefined);
    });

    it("does not fire when the row disables the default WITH a reason", async () => {
      const { actionFn, state } = await fire({
        id: "user-1",
        $actions: [],
        $disabledReasons: { block: "Already blocked" },
      });
      expect(actionFn).not.toHaveBeenCalled();
      expect(state.actions.lastResult.value.has("block")).toBe(false);
    });

    it("does not fire on Enter either", async () => {
      const { actionFn } = await fire(
        { id: "user-1", $actions: [], $disabledReasons: { block: "Already blocked" } },
        "enter",
      );
      expect(actionFn).not.toHaveBeenCalled();
    });

    it("does not fire when the row hides the default (disabled without a reason)", async () => {
      const { actionFn } = await fire({ id: "user-1", $actions: [] });
      expect(actionFn).not.toHaveBeenCalled();
    });

    it("does not prompt for a gated default that declares promptText", async () => {
      const { state } = await fire(
        { id: "user-1", $actions: [], $disabledReasons: { block: "Already blocked" } },
        "request",
        { ...def, promptText: "Block $1?" },
      );
      expect(state.confirmRequest.value).toBeNull();
    });

    it("does not fire a default the :row-actions policy excludes", async () => {
      const { actionFn } = await fire({ id: "user-1", $actions: ["block"] }, "request", def, {
        exclude: ["block"],
      });
      expect(actionFn).not.toHaveBeenCalled();
    });

    it("does not fire a default left out of the policy's include list (Enter)", async () => {
      const { actionFn } = await fire({ id: "user-1" }, "enter", def, { include: ["other"] });
      expect(actionFn).not.toHaveBeenCalled();
    });

    it("applies the policy's overrides — an overridden promptText asks first", async () => {
      const { state, actionFn } = await fire({ id: "user-1" }, "request", def, {
        overrides: { block: { promptText: "Really block $1?" } },
      });
      expect(state.confirmRequest.value?.message).toBe("Really block user-1?");
      expect(actionFn).not.toHaveBeenCalled();
    });

    it("does not run, and says so, when nothing on the page can ask", async () => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      const inputForm = { ...block, name: "move", inputForm: "MoveInput" };
      const { state, actionFn } = startState({ rowActions: [def, inputForm] });
      const row = { id: "user-1" };
      vi.useFakeTimers();
      const settled = async <T>(promise: Promise<T>) => {
        await vi.runAllTimersAsync();
        return promise;
      };
      const sure = state.actions.trigger({ ...def, promptText: "Sure?" }, { row });
      expect(await settled(sure)).toBeUndefined();
      expect(await settled(state.actions.trigger(inputForm, { row }))).toBeUndefined();
      expect(await settled(state.prompt("Discard?"))).toBe(false);
      expect(actionFn).not.toHaveBeenCalled();
      expect(warn.mock.calls.map(([said]) => String(said).split(",")[0])).toEqual([
        '[atscript-ui] The question "Sure?" is not shown',
        '[atscript-ui] The form of the action "move" is not shown',
        '[atscript-ui] The question "Discard?" is not shown',
      ]);

      // A dialog mounted for the question itself is one.
      const answer = state.prompt("Discard?");
      await Promise.resolve();
      expect(state.confirmRequest.value?.message).toBe("Discard?");
      await vi.runAllTimersAsync();
      state.acceptPrompt();
      expect(await answer).toBe(true);
      vi.useRealTimers();
      warn.mockRestore();
    });

    it("a form that runs is not taken for one that nothing shows", async () => {
      let done = () => {};
      const actionImpl = () => new Promise<void>((resolve) => (done = resolve));
      const inputForm = { ...block, name: "move", inputForm: "MoveInput" };
      const { state } = startState({ rowActions: [inputForm], actionImpl });
      vi.useFakeTimers();
      const result = state.actions.trigger(inputForm, { row: { id: "user-1" } });
      await Promise.resolve();
      state.acceptActionForm({ to: "x" });
      await vi.runAllTimersAsync();
      vi.useRealTimers();
      expect(state.actionFormRequest.value).not.toBeNull();
      done();
      expect(await result).toMatchObject({ ok: true });
    });

    it("a registered @main-action listener still receives the request (the app decides)", async () => {
      const { state, actionFn } = startState({
        rowActions: [def],
        defaultRow: def,
        row: { id: "user-1", $actions: [] },
      });
      const listener = vi.fn();
      state.registerMainActionListener(listener);
      state.setActive(0);
      state.requestMainAction(new MouseEvent("dblclick"));
      expect(listener).toHaveBeenCalledTimes(1);
      expect(actionFn).not.toHaveBeenCalled();
    });
  });
});
