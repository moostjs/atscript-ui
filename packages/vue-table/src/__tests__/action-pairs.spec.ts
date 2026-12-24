import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import { actionPairs } from "../../../ui-core/src/__tests__/action-pairs";
import AsTableActions from "../components/as-table-actions.vue";
import AsTableRoot from "../components/as-table-root.vue";
import AsTable from "../components/as-table.vue";
import { clearTableCache } from "../composables/use-table";
import { createDefaultCellTypes } from "../composables/create-default-cell-types";

let unmount: () => void;
afterEach(() => {
  unmount();
  clearTableCache();
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

// WHY: a link of the app closed the menu and went nowhere, and its test read only the address.
describe("each kind of action does what it says in each place", () => {
  const pairs = [...actionPairs(), ...actionPairs(false)];
  it.each(pairs.map(({ name, open }) => [name, open] as const))("%s", async (_, open) => {
    const { props, isRemove, selected, use, effect, expected } = open();
    const wrapper = mount(
      () =>
        h(
          AsTableRoot as never,
          {
            ...props,
            types: createDefaultCellTypes(),
            rowValueFn: (row: Record<string, unknown>) => row.id,
            selectedRows: selected,
          },
          {
            default: () => [
              h(AsTableActions as never),
              h(AsTable as never, { rowActionsColumn: "last", rowDelete: isRemove }),
            ],
          },
        ),
      { attachTo: document.body },
    );
    unmount = () => wrapper.unmount();
    await flushPromises();
    await flushPromises();
    await use(wrapper.element.parentElement!, flushPromises);
    expect(effect).toEqual(expected);
  });
});
