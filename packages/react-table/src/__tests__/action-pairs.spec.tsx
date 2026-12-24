import { afterEach, describe, expect, it, vi } from "vitest";
import { actionPairs } from "../../../ui-core/src/__tests__/action-pairs";
import { AsTable, AsTableActions, AsTableRoot, createDefaultCellTypes } from "../index";
import { render, settle } from "./helpers";

const types = createDefaultCellTypes();
afterEach(() => vi.restoreAllMocks());

// WHY: a link of the app closed the menu and went nowhere, and its test read only the address.
describe("each kind of action does what it says in each place", () => {
  const pairs = [...actionPairs(), ...actionPairs(false)];
  it.each(pairs.map(({ name, open }) => [name, open] as const))("%s", async (_, open) => {
    const { props, isRemove, selected, use, effect, expected } = open();
    const { container } = await render(
      <AsTableRoot
        {...props}
        types={types}
        rowValueFn={(row) => row.id}
        defaultSelectedRows={selected}
      >
        <AsTableActions />
        <AsTable rowActionsColumn="last" rowDelete={isRemove} />
      </AsTableRoot>,
    );
    await use(container, settle);
    expect(effect).toEqual(expected);
  });
});
