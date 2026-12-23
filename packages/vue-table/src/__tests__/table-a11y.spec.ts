import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { createMockClient, createMockMeta, mockColumn, mountWithTableContext } from "./helpers";

afterEach(() => {
  document.body.innerHTML = "";
});

async function mountRows(component: unknown, count: number) {
  const rows = Array.from({ length: count }, (_, id) => ({ id, name: `r${id}` }));
  const { state, wrapper } = mountWithTableContext(component, {
    columns: [mockColumn("name")],
    client: createMockClient({ meta: createMockMeta(["id", "name"]), data: rows, count }).client,
    seedRows: rows,
  });
  await flushPromises();
  // happy-dom lays nothing out, so the window table has measured room for no row.
  state.viewportRowCount.value = 3;
  await flushPromises();
  return { state, wrapper };
}

describe.each([
  ["AsTable", AsTable],
  ["AsWindowTable", AsWindowTable],
])("<%s>", (_, component) => {
  it("numbers the header row, not the row group around it", async () => {
    const { wrapper } = await mountRows(component, 1);
    expect(wrapper.find("thead").attributes("aria-rowindex")).toBeUndefined();
    expect(wrapper.find("thead tr").attributes("aria-rowindex")).toBe("1");
  });

  it("names the active row only while there is one", async () => {
    const { state, wrapper } = await mountRows(component, 1);
    const active = () => wrapper.find("tbody").attributes("aria-activedescendant");
    expect(active()).toBeUndefined();
    state.setActive(0);
    await nextTick();
    expect(active()).toBe(state.rowId(0));
    state.clearActive();
    await nextTick();
    expect(active()).toBeUndefined();
  });
});

it("<AsWindowTable> names no active row that is scrolled away", async () => {
  const { state, wrapper } = await mountRows(AsWindowTable, 10);
  const active = () => wrapper.find("tbody").attributes("aria-activedescendant");
  state.setActive(0);
  await nextTick();
  expect(active()).toBe(state.rowId(0));
  state.topIndex.value = 5;
  await nextTick();
  expect(state.activeIndex.value).toBe(0);
  expect(active()).toBeUndefined();
});

it("<AsTable> with `virtualRowHeight` names no active row that is not rendered", async () => {
  const rows = Array.from({ length: 1000 }, (_, id) => ({ id, name: `r${id}` }));
  const { state, wrapper } = mountWithTableContext(AsTable, {
    columns: [mockColumn("name")],
    seedRows: rows,
    props: { virtualRowHeight: 30 },
  });
  const box = wrapper.find("[data-virtual-scroll]").element as HTMLElement;
  // happy-dom lays nothing out: a box of ten rows.
  Object.defineProperty(box, "offsetHeight", { value: 300 });
  Object.defineProperty(box, "offsetWidth", { value: 300 });
  await flushPromises();
  await wrapper.setProps({});
  state.setActive(0);
  await flushPromises();
  const active = () => wrapper.find("tbody").attributes("aria-activedescendant");
  expect(active()).toBe(state.rowId(0));
  expect(document.getElementById(active()!)).not.toBeNull();
  box.scrollTop = 15_000;
  box.dispatchEvent(new Event("scroll"));
  await flushPromises();
  expect(document.getElementById(state.rowId(0))).toBeNull();
  expect(state.activeIndex.value).toBe(0);
  expect(active()).toBeUndefined();
});

describe("the dropdown of <AsFilterField>", () => {
  async function openDropdown() {
    const column = mockColumn("status", {
      type: "enum",
      options: Array.from({ length: 12 }, (_, i) => ({ key: `k${i}`, label: `Label ${i}` })),
    });
    const { state, wrapper } = mountWithTableContext(AsFilterField, {
      columns: [column],
      props: { column },
    });
    state.setFieldFilter("status", [{ type: "eq", value: ["k0"] }]);
    await flushPromises();
    const input = wrapper.find("input");
    await input.trigger("focus");
    await flushPromises();
    const popup = document.querySelector<HTMLElement>(".as-filter-field-dropdown")!;
    return { state, wrapper, input, popup };
  }

  it("has a named list box with nothing but options, which the input points to", async () => {
    const { input, popup } = await openDropdown();
    const listbox = popup.querySelector("[role=listbox]")!;
    expect(popup.getAttribute("role")).toBeNull();
    expect(popup.getAttribute("aria-multiselectable")).toBeNull();
    expect(listbox.getAttribute("aria-label")).toBe("status");
    expect(listbox.getAttribute("aria-multiselectable")).toBe("true");
    expect(input.attributes("aria-controls")).toBe(listbox.id);
    expect(listbox.children).toHaveLength(12);
    for (const child of listbox.children) expect(child.getAttribute("role")).toBe("option");
    expect(listbox.closest("table")!.getAttribute("role")).toBe("presentation");
  });

  it("has no tab stop: Tab goes on to the next field", async () => {
    const { popup } = await openDropdown();
    const buttons = [...popup.querySelectorAll("button")];
    // The header's, "Reset" and "See all".
    expect(buttons).toHaveLength(3);
    for (const el of [...buttons, ...popup.querySelectorAll("[tabindex], [data-virtual-scroll]")]) {
      expect(el.getAttribute("tabindex")).toBe("-1");
    }
  });

  it("keeps the focus in the input when a button of its footer is pressed", async () => {
    const { popup } = await openDropdown();
    const press = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    popup.querySelector(".as-filter-field-dropdown-footer button")!.dispatchEvent(press);
    expect(press.defaultPrevented).toBe(true);
  });

  it("is reset by Ctrl+Backspace in the empty input", async () => {
    const { state, input } = await openDropdown();
    state.setFieldFilter("status", [
      { type: "eq", value: ["k0"] },
      { type: "eq", value: ["k1"] },
      { type: "eq", value: ["k2"] },
    ]);
    await nextTick();
    await input.trigger("keydown", { key: "Backspace" });
    expect(state.filters.value.status).toHaveLength(2);
    await input.trigger("keydown", { key: "Backspace", ctrlKey: true });
    expect(state.filters.value.status).toBeUndefined();
  });
});
