import { describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import type { FilterCondition } from "@atscript/ui-table";
import { createColumnMenu } from "./column-menu";
import { fitColumnWidth } from "./column-fit";
import { kbd, mockColumn } from "../__tests__/table-helpers";
import { countListeners, sized } from "../__tests__/dom-helpers";

function setup(
  over: { sortable?: boolean; filters?: FilterCondition[]; w?: string; fit?: boolean } = {},
) {
  const open = ref(false);
  const order = ref<"asc" | "desc" | null>(null);
  const on = {
    onSort: vi.fn(),
    onFilter: vi.fn(),
    onFiltersOff: vi.fn(),
    onFitWidth: vi.fn(),
    onResetWidth: vi.fn(),
    onHide: vi.fn(),
  };
  const menu = createColumnMenu({
    open,
    column: () => mockColumn("name", { sortable: over.sortable ?? true }),
    order: () => order.value,
    filters: () => over.filters,
    config: () => ({ sort: true, filters: true, hide: true, resetWidth: true }),
    widthEntry: () => ({ w: over.w ?? "10em", d: "10em" }),
    ...on,
    onFitWidth: () => (over.fit === false ? undefined : on.onFitWidth),
  });
  const press = async (key: string, init: KeyboardEventInit = {}) => {
    open.value = true;
    await nextTick();
    const event = kbd({ key, ...init });
    window.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { open, order, menu, on, press };
}

describe("createColumnMenu", () => {
  it("offers what the column can do", () => {
    const { menu } = setup({ sortable: false });
    expect(menu.showSort.value).toBe(false);
    expect(menu.showResetWidth.value).toBe(false);
    expect(menu.hasAnyItem.value).toBe(true);
    expect(setup({ w: "20em" }).menu.showResetWidth.value).toBe(true);
  });

  it("offers to fit the width where columns can be resized", async () => {
    const { menu, on, press } = setup();
    expect(menu.showFitWidth.value).toBe(true);
    menu.start();
    expect(await press("t")).toBe(true);
    expect(on.onFitWidth).toHaveBeenCalledTimes(1);
    const fixed = setup({ fit: false });
    expect(fixed.menu.showFitWidth.value).toBe(false);
    fixed.menu.start();
    expect(await fixed.press("t")).toBe(false);
  });

  it("the direction a column already has turns the sort off", () => {
    const { menu, order, on } = setup();
    menu.sort("asc");
    order.value = "asc";
    menu.sort("asc");
    menu.sort("desc");
    expect(on.onSort.mock.calls).toEqual([["asc"], [null], ["desc"]]);
  });

  it("takes its keys while it is open, and closes", async () => {
    const { menu, open, on, press } = setup();
    menu.start();
    expect(await press("H")).toBe(true);
    expect(on.onHide).toHaveBeenCalledTimes(1);
    expect(open.value).toBe(false);
    await nextTick();
    window.dispatchEvent(kbd({ key: "h" }));
    expect(on.onHide).toHaveBeenCalledTimes(1);
  });

  it("leaves other keys, shortcuts, and keys of entries it does not show", async () => {
    const { menu, open, on, press } = setup();
    menu.start();
    for (const [key, init] of [["x"], ["h", { metaKey: true }], ["c"], ["w"]] as const) {
      expect(await press(key, init)).toBe(false);
    }
    expect(open.value).toBe(true);
    expect([on.onHide, on.onFiltersOff, on.onResetWidth].flatMap((f) => f.mock.calls)).toEqual([]);
  });

  it("a stop while it is open takes the listener away; a start brings it back", async () => {
    const listeners = countListeners(window);
    const { menu, open } = setup();
    const stop = menu.start();
    open.value = true;
    await nextTick();
    expect(listeners()).toBe(1);
    stop();
    expect(listeners()).toBe(0);
    menu.start()();
    menu.start();
    expect(listeners()).toBe(1);
    open.value = false;
    await nextTick();
    expect(listeners()).toBe(0);
  });
});

describe("fitColumnWidth", () => {
  function table(thWidth: number) {
    const el = document.createElement("table");
    el.innerHTML = `<colgroup><col data-column-path="name" style="width: 90px;"></colgroup>
      <thead><tr><th data-column-path="name" style="width: 90px;"></th></tr></thead>`;
    el.style.minWidth = "100%";
    const th = sized(el.querySelector("th")!, { offsetWidth: thWidth });
    return { el, th };
  }

  it("is the natural width, at least the minimum", () => {
    expect(fitColumnWidth(table(120).th, 48)).toBe("120px");
    expect(fitColumnWidth(table(20).th, 48)).toBe("48px");
    expect(fitColumnWidth(document.createElement("th"), 48)).toBeUndefined();
  });

  it("leaves the table as it was", () => {
    const { el, th } = table(120);
    const before = el.outerHTML;
    fitColumnWidth(th, 48);
    expect(el.outerHTML).toBe(before);
  });
});
