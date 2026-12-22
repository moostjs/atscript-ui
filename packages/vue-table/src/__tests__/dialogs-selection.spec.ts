// @vitest-environment happy-dom
import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import AsConfigDialog from "../components/defaults/as-config-dialog.vue";
import AsFilterDialog from "../components/defaults/as-filter-dialog.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

// The dialogs' lists are virtual: they need a size to render rows.
beforeAll(() => {
  for (const [name, value] of [
    ["clientHeight", 400],
    ["offsetHeight", 40],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
  }
  HTMLElement.prototype.getBoundingClientRect = () =>
    ({ x: 0, y: 0, top: 0, left: 0, right: 400, bottom: 40, width: 400, height: 40 }) as DOMRect;
});

afterEach(() => {
  document.body.innerHTML = "";
});

const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];

describe("the columns list of the config dialog, searched", () => {
  async function searched(term: string) {
    const { state } = mountWithTableContext(AsConfigDialog, {
      columns: ["id", "name", "email", "city", "phone"].map((path) => mockColumn(path)),
    });
    state.columnNames.value = ["id", "name", "email"];
    state.configTab.value = "columns";
    state.configDialogOpen.value = true;
    await flushPromises();
    await new Promise((r) => setTimeout(r, 30));
    const search = all(".as-orderable-list-search")[0] as HTMLInputElement;
    search.value = term;
    search.dispatchEvent(new Event("input", { bubbles: true }));
    await nextTick();
    const [selectAll, none] = all(".as-orderable-list-toolbar-btn");
    async function apply() {
      await nextTick();
      all(".as-filter-btn-apply")[0]!.click();
      await nextTick();
      return state.columnNames.value;
    }
    return { selectAll: selectAll!, none: none!, apply };
  }

  // WHY: "Select all" under a search replaced the selection with the rows shown.
  it("selects the columns shown and keeps the ones the search hides", async () => {
    const { selectAll, apply } = await searched("city");
    selectAll.click();
    expect(await apply()).toEqual(["id", "name", "email", "city"]);
  });

  it("clears the columns shown only", async () => {
    const { none, apply } = await searched("email");
    none.click();
    expect(await apply()).toEqual(["id", "name"]);
  });
});

describe("the filter dialog's picked values", () => {
  // WHY: the picker kept a removed chip selected, and the next pick brought it back.
  it("a removed chip stays removed when another value is picked", async () => {
    const status = mockColumn("status", {
      type: "enum",
      options: ["a", "b", "c", "d"].map((key) => ({ key, label: key.toUpperCase() })),
    });
    const { state } = mountWithTableContext(AsFilterDialog, {
      columns: [mockColumn("id"), status],
    });
    state.setFieldFilter("status", [
      { type: "eq", value: ["a"] },
      { type: "eq", value: ["b"] },
    ]);
    state.openFilterDialog(status);
    await flushPromises();
    await new Promise((r) => setTimeout(r, 30));
    await flushPromises();
    const rows = () => all(".as-filter-dialog-content tbody tr");
    const picked = () =>
      rows()
        .filter((row) => row.getAttribute("aria-selected") === "true")
        .map((row) => row.textContent!.trim());
    expect(picked()).toEqual(["A", "B"]);

    all(".as-filter-dialog-chip-remove")[0]!.click();
    await flushPromises();
    expect(picked()).toEqual(["B"]);

    rows()
      .find((row) => row.textContent!.trim() === "D")!
      .click();
    await flushPromises();
    all(".as-filter-btn-apply")[0]!.click();
    await flushPromises();
    expect(state.filters.value["status"]).toEqual([
      { type: "eq", value: ["b"] },
      { type: "eq", value: ["d"] },
    ]);
  });
});

describe("the active tab's focus, on open and after a Ctrl+digit switch", () => {
  const focused = () => document.activeElement as HTMLElement;
  const press = (key: string) =>
    focused().dispatchEvent(new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true }));
  /** Waits (the focus call takes a tick and a frame) until the named tab's panel holds the focus. */
  const expectFocusIn = (tab: string) =>
    vi.waitFor(() => {
      const panel = focused().closest("[role='tabpanel']");
      const trigger = document.getElementById(panel?.getAttribute("aria-labelledby") ?? "");
      expect(trigger?.textContent).toContain(tab);
    });

  it("config dialog: the tab's own search", async () => {
    const { state } = mountWithTableContext(AsConfigDialog, { columns: [mockColumn("id")] });
    state.showConfigDialog("columns");
    await expectFocusIn("Columns");
    expect(focused().className).toContain("as-orderable-list-search");
    press("3");
    await expectFocusIn("Sorters");
    expect(focused().className).toContain("as-orderable-list-search");
  });

  it("filter dialog: the values, then the conditions", async () => {
    const status = mockColumn("status", { type: "enum", options: [{ key: "a", label: "A" }] });
    const { state } = mountWithTableContext(AsFilterDialog, { columns: [status] });
    state.openFilterDialog(status);
    await expectFocusIn("Values");
    press("2");
    await expectFocusIn("Conditions");
  });
});

describe("a filter field of a column that takes exact values only", () => {
  async function typed(text: string) {
    const country = mockColumn("country", { filterOps: ["$eq", "$ne", "$in", "$nin"] });
    const { state } = mountWithTableContext(AsFilterField, {
      columns: [mockColumn("id"), country],
      props: { column: country },
    });
    const input = all("input")[0] as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event("input", { bubbles: true }));
    await flushPromises();
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await flushPromises();
    return state.filters.value["country"];
  }

  it("filters by the text as the exact value", async () => {
    const exact = [{ type: "eq", value: ["NL"] }];
    expect(await typed("NL")).toEqual(exact);
    document.body.innerHTML = "";
    expect(await typed("=NL")).toEqual(exact);
  });

  it("refuses an operator the column does not take", async () => {
    expect(await typed(">NL")).toBeUndefined();
  });
});
