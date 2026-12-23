import type { SyntheticEvent } from "react";
import { expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableActions,
  AsTableRoot,
  createDefaultCellTypes,
  type RowActionsConfig,
} from "../index";
import { click, press, render, settle } from "./helpers";
import { server } from "./server";

const types = createDefaultCellTypes();

/** Records the events an app hears of, as the types say them: React's. */
async function page(rowActions: RowActionsConfig, withMainAction = false) {
  const { url, clientFactory } = server();
  const heard: string[] = [];
  const hear = (event: SyntheticEvent | undefined) =>
    void heard.push(event?.nativeEvent ? event.type : "not React's");
  const view = await render(
    <AsTableRoot
      url={url}
      clientFactory={clientFactory}
      limit={5}
      types={types}
      rowActions={rowActions}
      onAction={(_action, _ids, _result, event) => hear(event)}
      onMainAction={withMainAction ? (_row, _index, event) => hear(event) : undefined}
    >
      <AsTableActions />
      <AsTable rowActionsColumn="last" />
    </AsTableRoot>,
  );
  return { ...view, heard };
}

const extra = (...names: string[]): RowActionsConfig => ({
  extra: names.map((name) => ({ name, label: name, onInvoke: vi.fn() })),
});

it("an action tells of React's event: from a button, from a menu by mouse and by key", async () => {
  const one = await page(extra("open"));
  await click(one.container.querySelector("tbody .as-row-actions-btn"));
  expect(one.heard).toEqual(["click"]);
  one.unmount();

  const two = await page(extra("open", "print"));
  for (const run of [
    (item: Element) => click(item),
    (item: Element) => {
      (item as HTMLElement).focus();
      press(item, "Enter");
      return settle();
    },
  ]) {
    await click(two.container.querySelector("tbody .as-row-actions-more"));
    await run(document.querySelector("[role=menuitem]")!);
  }
  expect(two.heard).toEqual(["click", "click"]);
});

it("a row that is opened tells of React's event: a double click and Enter", async () => {
  const { container, heard } = await page({}, true);
  const row = container.querySelector("tbody tr")!;
  row.dispatchEvent(new MouseEvent("dblclick", { bubbles: true, detail: 2 }));
  await settle();
  press(container.querySelector("tbody")!, "Enter");
  await settle();
  expect(heard).toEqual(["dblclick", "keydown"]);
});
