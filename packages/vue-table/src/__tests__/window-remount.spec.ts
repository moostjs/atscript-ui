// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import type { Client } from "@atscript/db-client";
import { h, ref } from "vue";
import AsTableRoot from "../components/as-table-root.vue";
import AsWindowTable from "../components/as-window-table.vue";
import { clearTableCache } from "../composables/use-table";
import { createMockClient, createMockMeta } from "./helpers";

const ROW = 48;
const BOX = 36 + 10 * ROW;

// happy-dom has no layout: the box of the rows has room for 10.
beforeEach(() => {
  for (const name of ["offsetHeight", "clientHeight"] as const) {
    vi.spyOn(HTMLElement.prototype, name, "get").mockImplementation(heightOf);
  }
});
afterEach(() => {
  clearTableCache();
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

function heightOf(this: HTMLElement): number {
  if (this.classList.contains("as-window-table-wrapper")) return BOX;
  const rows = this.querySelectorAll(".as-window-row-pool > tr").length * ROW;
  if (this.classList.contains("as-window-row-pool")) return this.children.length * ROW;
  return this.tagName === "TABLE" ? 36 + rows : 0;
}

it("asks for its rows once, also when it is shown again", async () => {
  const rows = Array.from({ length: 97 }, (_, id) => ({ id, name: `Row ${id}` }));
  const { client } = createMockClient({ meta: createMockMeta(["id", "name"]), data: rows });
  const asked: number[][] = [];
  const queryFn = async (_query: unknown, page: number, size: number) => {
    asked.push([page, size]);
    const data = rows.slice((page - 1) * size, page * size);
    return { data, page, itemsPerPage: size, pages: Math.ceil(97 / size), count: 97 };
  };
  const shown = ref(true);
  const wrapper = mount(
    () =>
      shown.value &&
      h(
        AsTableRoot as never,
        { url: "/remount", clientFactory: () => client as Client, queryFn },
        { default: () => h(AsWindowTable as never, { rowHeight: ROW }) },
      ),
    { attachTo: document.body },
  );
  const settle = async () => {
    for (let i = 0; i < 4; i++) await flushPromises();
  };
  await settle();
  expect(asked.splice(0)).toEqual([[1, 100]]);
  for (let time = 0; time < 2; time++) {
    shown.value = false;
    await settle();
    shown.value = true;
    await settle();
    expect(asked.splice(0)).toEqual([[1, 100]]);
    expect(wrapper.text()).toContain("Row 0");
  }
});
