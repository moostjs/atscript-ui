import { afterEach, describe, expect, it, vi } from "vitest";
import {
  actionPairs,
  scriptPairs,
  type ActionPair,
} from "../../../ui-core/src/__tests__/action-pairs";
import { AsTable, AsTableActions, AsTableRoot, createDefaultCellTypes } from "../index";
import { render, settle } from "./helpers";

const types = createDefaultCellTypes();
afterEach(() => vi.restoreAllMocks());

/** The page with the table of a pair. */
async function renderPair({ props, isRemove, selected }: ActionPair): Promise<HTMLElement> {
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
  return container;
}

// WHY: a link of the app closed the menu and went nowhere, and its test read only the address.
describe("each kind of action does what it says in each place", () => {
  const pairs = [...actionPairs(), ...actionPairs(false)];
  it.each(pairs.map(({ name, open }) => [name, open] as const))("%s", async (_, open) => {
    const pair = open();
    await pair.use(await renderPair(pair), settle);
    expect(pair.effect).toEqual(pair.expected);
  });
});

// WHY: a click with Ctrl is the browser's, which ran the script.
describe("an address that is a script is no link in any place", () => {
  it.each(scriptPairs().map(({ name, open }) => [name, open] as const))("%s", async (_, open) => {
    const opened = vi.spyOn(window, "open").mockImplementation(() => null);
    const pair = open();
    expect(await pair.look(await renderPair(pair), settle)).toEqual([]);
    expect(opened).not.toHaveBeenCalled();
    expect(pair.effect.went).toEqual([]);
  });
});
