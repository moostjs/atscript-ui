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
  it("is a list box whose options have no table around them", async () => {
    const column = mockColumn("status", {
      type: "enum",
      options: [
        { key: "a", label: "Active" },
        { key: "b", label: "Blocked" },
      ],
    });
    const { wrapper } = mountWithTableContext(AsFilterField, {
      columns: [column],
      props: { column },
    });
    await flushPromises();
    await wrapper.find("input").trigger("focus");
    await flushPromises();
    const listbox = document.querySelector("[role=listbox]")!;
    const options = [...listbox.querySelectorAll("[role=option]")];
    expect(options).toHaveLength(2);
    // The parts of a `presentation` table are presentational too.
    expect(options[0]!.closest("table")!.getAttribute("role")).toBe("presentation");
    for (let el = options[0]!.parentElement!; el !== listbox; el = el.parentElement!) {
      expect([null, "presentation"]).toContain(el.getAttribute("role"));
    }
  });
});
