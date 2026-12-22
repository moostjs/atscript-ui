import { flushPromises } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import AsTable from "../components/as-table.vue";
import AsWindowTable from "../components/as-window-table.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

afterEach(() => {
  document.body.innerHTML = "";
});

describe.each([
  ["AsTable", AsTable],
  ["AsWindowTable", AsWindowTable],
])("<%s>", (_, component) => {
  async function mountTable() {
    const { state, wrapper } = mountWithTableContext(component, {
      columns: [mockColumn("name")],
      seedRows: [{ id: 1, name: "a" }],
    });
    await nextTick();
    return { state, wrapper };
  }

  it("numbers the header row, not the row group around it", async () => {
    const { wrapper } = await mountTable();
    expect(wrapper.find("thead").attributes("aria-rowindex")).toBeUndefined();
    expect(wrapper.find("thead tr").attributes("aria-rowindex")).toBe("1");
  });

  it("names the active row only while there is one", async () => {
    const { state, wrapper } = await mountTable();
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
