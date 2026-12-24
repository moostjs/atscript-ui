import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { h } from "vue";
import {
  actionPairs,
  scriptPairs,
  type ActionPair,
} from "../../../ui-core/src/__tests__/action-pairs";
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

/** The page with the table of a pair. */
async function mountPair({ props, isRemove, selected }: ActionPair): Promise<HTMLElement> {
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
  return wrapper.element.parentElement!;
}

// WHY: a link of the app closed the menu and went nowhere, and its test read only the address.
describe("each kind of action does what it says in each place", () => {
  const pairs = [...actionPairs(), ...actionPairs(false)];
  it.each(pairs.map(({ name, open }) => [name, open] as const))("%s", async (_, open) => {
    const pair = open();
    await pair.use(await mountPair(pair), flushPromises);
    expect(pair.effect).toEqual(pair.expected);
  });
});

// WHY: a click with Ctrl is the browser's, which ran the script.
describe("an address that is a script is no link in any place", () => {
  it.each(scriptPairs().map(({ name, open }) => [name, open] as const))("%s", async (_, open) => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null);
    const pair = open();
    expect(await pair.look(await mountPair(pair), flushPromises)).toEqual([]);
    expect(opened).not.toHaveBeenCalled();
    expect(pair.effect.went).toEqual([]);
  });
});
