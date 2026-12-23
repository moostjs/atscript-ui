import { useEffect } from "react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import {
  AsTable,
  AsTableRoot,
  createDefaultCellTypes,
  useTable,
  type AsTableControls,
  type AsTableHandle,
  type AsTableProps,
} from "../index";
import { click, press, render, settle } from "./helpers";
import { server } from "./server";

/** React sends its events to the parents of a menu or a dialog in the tree, wherever it is in the page. */
const Elsewhere = () => createPortal(<button type="button" className="elsewhere" />, document.body);

const types = createDefaultCellTypes();

async function page(controls: AsTableControls, props: AsTableProps = {}) {
  const api = server();
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({ url: api.url, clientFactory: api.clientFactory, limit: 5 });
    useEffect(() => {
      table = own;
    });
    return (
      <AsTableRoot table={own} types={types} controls={controls}>
        <AsTable {...props} />
      </AsTableRoot>
    );
  }
  const view = await render(<Page />);
  return { ...view, table };
}

const opened = async () => {
  const dialog = await vi.waitFor(() => {
    const found = document.querySelector<HTMLElement>("[role=dialog]");
    if (!found) throw new Error("There is no dialog.");
    return found;
  });
  await settle();
  return dialog;
};
const elsewhere = () => document.querySelector(".elsewhere")!;
const activeTab = (dialog: HTMLElement) =>
  dialog.querySelector("[role=tab][aria-selected=true]")!.textContent;

describe("a key in a dialog above another one", () => {
  it("does not switch the tab of the filter dialog below", async () => {
    const { table } = await page({ filterValueHelp: Elsewhere });
    table.openFilterDialog(table.getState().allColumns.find((c) => c.path === "status")!);
    const dialog = await opened();
    const before = activeTab(dialog);
    press(elsewhere(), "2", { ctrlKey: true });
    await settle();
    expect(activeTab(dialog)).toBe(before);
    press(dialog, "2", { ctrlKey: true });
    await settle();
    expect(activeTab(dialog)).not.toBe(before);
  });

  it("does not switch the tab of the settings below", async () => {
    const { table } = await page({ fieldsSelector: Elsewhere });
    table.showConfigDialog("columns");
    const dialog = await opened();
    press(elsewhere(), "3", { metaKey: true });
    await settle();
    expect(table.getState().configTab).toBe("columns");
    press(dialog, "3", { metaKey: true });
    await settle();
    expect(table.getState().configTab).toBe("sorters");
  });
});

it("a click in the menu of a row's actions is none on the row for `rowAttrs`", async () => {
  const onClick = vi.fn();
  const onPointerEnter = vi.fn();
  const onClickCapture = vi.fn();
  const { container } = await page(
    {},
    {
      cells: { name: ({ row }) => (row.id === "p0" ? <Elsewhere /> : String(row.name)) },
      rowAttrs: () => ({ onClick, onClickCapture, onPointerEnter }),
    },
  );
  await click(elsewhere());
  expect(onClick).not.toHaveBeenCalled();
  expect(onClickCapture).not.toHaveBeenCalled();
  await click(container.querySelector("tbody td"));
  expect(onClick).toHaveBeenCalledOnce();
  expect(onClickCapture).toHaveBeenCalledOnce();
});
