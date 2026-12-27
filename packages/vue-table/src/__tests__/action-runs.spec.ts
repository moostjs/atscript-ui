import { Client, ClientError } from "@atscript/db-client";
import { defineAnnotatedType } from "@atscript/typescript/utils";
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import AsActionFormDialog from "../components/defaults/as-action-form-dialog.vue";
import type { TVueTableActionInfo } from "../types";
import { kbd, mockColumn, mountTableState, mountWithTableContext } from "./helpers";

afterEach(() => {
  document.body.innerHTML = "";
});

const charge = {
  name: "charge",
  label: "Charge",
  level: "row",
  processor: "backend",
  value: "/x/actions/charge",
} as TVueTableActionInfo;
const reschedule = {
  ...charge,
  name: "reschedule",
  inputForm: "Reschedule",
} as TVueTableActionInfo;

function deferredActions() {
  const settle: { resolve: (v: unknown) => void; reject: (e: unknown) => void }[] = [];
  const action = vi.fn(() => new Promise((resolve, reject) => settle.push({ resolve, reject })));
  return { action, settle };
}

describe("a trigger while the same run is under way", () => {
  // WHY: a double click charged twice.
  it("is ignored; another row runs beside it; once settled it runs again", async () => {
    const { action, settle } = deferredActions();
    const { state } = mountTableState({
      client: { action, pages: async () => ({ data: [], count: 0 }) } as unknown as Client,
    });
    const run = (id: number) => state.actions.trigger(charge, { ids: [{ id }] });
    const first = run(1);
    const again = run(1);
    const other = run(2);
    await flushPromises();
    expect(await again).toBeUndefined();
    expect(action).toHaveBeenCalledTimes(2);

    // busy until the last run of the action settles
    settle[1]!.resolve({});
    await other;
    expect(state.actions.invoking.value.has("charge")).toBe(true);
    settle[0]!.resolve({});
    expect(await first).toMatchObject({ ok: true });
    expect(state.actions.invoking.value.has("charge")).toBe(false);

    void run(1);
    await flushPromises();
    expect(action).toHaveBeenCalledTimes(3);
  });
});

describe("an action with an input form, closed while it runs", () => {
  // WHY: the second submit was dropped as a double click and its dialog closed as if it had run.
  it("runs again for another input", async () => {
    const { action, settle } = deferredActions();
    const { state } = mountTableState({
      client: {
        action,
        pages: async () => ({ data: [], count: 0 }),
        getActionForm: async () => ({}),
      } as unknown as Client,
    });
    const trigger = () => state.actions.trigger(reschedule, { ids: [{ id: 1 }] });
    const first = trigger();
    await nextTick();
    state.acceptActionForm({ day: "Mon" });
    // submitted twice at once: one run
    state.acceptActionForm({ day: "Mon" });
    state.dismissActionForm();
    await nextTick();
    const second = trigger();
    await nextTick();
    state.acceptActionForm({ day: "Tue" });
    await flushPromises();
    expect(action.mock.calls.map((c) => (c as unknown[])[2])).toEqual([
      { day: "Mon" },
      { day: "Tue" },
    ]);
    expect(state.actionFormRequest.value).not.toBeNull();
    for (const s of settle) s.resolve({});
    expect([(await first)?.ok, (await second)?.ok]).toEqual([true, true]);
    expect(state.actionFormRequest.value).toBeNull();
  });
});

describe("a refused action with an input form", () => {
  const type = defineAnnotatedType("object")
    .prop("when", defineAnnotatedType().designType("string").$type)
    .prop("note", defineAnnotatedType().designType("string").$type).$type;

  async function submitted() {
    const { action, settle } = deferredActions();
    const { state } = mountWithTableContext(AsActionFormDialog, {
      client: {
        action,
        getActionForm: async () => type,
        pages: async () => ({ data: [], count: 0 }),
      } as unknown as Client,
    });
    const done = vi.fn();
    void state.actions.trigger(reschedule, { ids: [{ id: 1 }] }).then(done);
    await flushPromises();
    await vi.dynamicImportSettled();
    await flushPromises();
    const inputs = () => [...document.querySelectorAll<HTMLInputElement>(".as-form input")];
    const submit = async () => {
      document.querySelector(".as-form")!.dispatchEvent(new Event("submit", { cancelable: true }));
      await flushPromises();
    };
    inputs()[0]!.value = "yesterday";
    inputs()[0]!.dispatchEvent(new Event("input"));
    await submit();
    return { state, action, settle, done, inputs, submit };
  }
  const refusal = (errors: { path: string; message: string }[]) =>
    new ClientError(400, { message: "Not possible", statusCode: 400, errors });

  it("stays open with what was typed and the server's field errors", async () => {
    const { state, action, settle, done, inputs, submit } = await submitted();
    expect(state.actionForm.value).toMatchObject({ busy: true, errors: undefined });
    await submit();
    expect(action).toHaveBeenCalledTimes(1);

    settle[0]!.reject(refusal([{ path: "when", message: "In the past" }]));
    await flushPromises();
    expect(done).not.toHaveBeenCalled();
    expect(state.actionForm.value).toMatchObject({ busy: false, errors: { when: "In the past" } });
    expect(inputs()[0]!.value).toBe("yesterday");
    expect(inputs()[0]!.getAttribute("aria-invalid")).toBe("true");
    expect(document.body.textContent).toContain("In the past");

    await submit();
    settle[1]!.resolve({ ok: true });
    await flushPromises();
    expect(done.mock.calls[0]![0]).toMatchObject({ ok: true });
    expect(state.actionFormRequest.value).toBeNull();
  });

  it("shows the message when no field is named; closing it answers with the refusal", async () => {
    const { state, settle, done } = await submitted();
    settle[0]!.reject(refusal([]));
    await flushPromises();
    expect(document.querySelector(".as-form-error")!.textContent).toContain("Not possible");
    state.dismissActionForm();
    await flushPromises();
    expect(done.mock.calls[0]![0]).toMatchObject({ ok: false });
  });

  // WHY: the client puts the seconds into an entry of `errors`, so that list is not empty.
  it("a server that asks to come back later is told above the button, at no field", async () => {
    const { state, settle } = await submitted();
    const fetch = async () =>
      new Response('{"error":"busy"}', { status: 503, headers: { "Retry-After": "5" } });
    settle[0]!.reject(await new Client("/", { fetch }).query().catch((error: unknown) => error));
    await flushPromises();
    expect(state.actionForm.value!.errors).toEqual({ __form: "HTTP 503" });
    expect(document.querySelector(".as-form-error")!.textContent).toContain("HTTP 503");
    expect(document.querySelector("[aria-invalid=true]")).toBeNull();
  });
});

describe('Enter with select="multi"', () => {
  const rows = [
    { id: 1, name: "Ann" },
    { id: 2, name: "Bob" },
  ];
  const mountRows = (table: unknown, selectOn: string, withListener: boolean) => {
    const onMainAction = vi.fn();
    const { state, wrapper } = mountWithTableContext(table, {
      columns: [mockColumn("name")],
      seedRows: rows,
      props: { select: "multi", selectOn, ...(withListener && { onMainAction }) },
      onReady: (s) => (s.viewportRowCount.value = 5),
    });
    const press = async (key: string) => {
      state.setActive(1);
      wrapper.find("tbody").element.dispatchEvent(kbd({ key }));
      await nextTick();
    };
    return { state, press, onMainAction };
  };

  it.each([
    ["AsTable", AsTable],
    ["AsWindowTable", AsWindowTable],
  ])('%s, select-on="control": Enter runs the main action, Space selects', async (_, table) => {
    const { state, press, onMainAction } = mountRows(table, "control", true);
    await press("Enter");
    expect(onMainAction.mock.calls[0]![0]).toEqual(rows[1]);
    expect(state.selectedCount.value).toBe(0);
    await press(" ");
    expect(state.selectedCount.value).toBe(1);
    expect(onMainAction).toHaveBeenCalledTimes(1);
  });

  it("without a main action, or with select-on row, Enter selects", async () => {
    const none = mountRows(AsTable, "control", false);
    await none.press("Enter");
    expect(none.state.selectedCount.value).toBe(1);
    const row = mountRows(AsTable, "row", true);
    await row.press("Enter");
    expect(row.state.selectedCount.value).toBe(1);
    expect(row.onMainAction).not.toHaveBeenCalled();
  });
});
