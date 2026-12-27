import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import type { FilterCondition } from "@atscript/ui-table";
import { act } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import {
  AsFilters,
  AsTableRoot,
  useTable,
  type AsFiltersProps,
  type AsTableHandle,
} from "../index";
import { click, render, settle, type } from "./helpers";
import { server } from "./server";

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const typed = () => (find(".as-filter-field-search") as HTMLInputElement).value;
const fold = () => find(".as-filters-fold");
const lineOf = (el: Element) => el.textContent!.replace(/\s+/gu, " ").trim();
const paths = () => [...document.querySelectorAll(".as-filter-field-label")].map(lineOf);
const isNarrow = (matches: boolean) =>
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches }));

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
beforeEach(() => isNarrow(true));

async function setup(props: AsFiltersProps = {}) {
  const api = server();
  let table!: AsTableHandle;
  function Page(own: AsFiltersProps) {
    table = useTable({ url: api.url, clientFactory: api.clientFactory });
    return (
      <AsTableRoot table={table}>
        <AsFilters fold filterFields={["name", "price"]} {...own} />
      </AsTableRoot>
    );
  }
  const view = await render(<Page {...props} />);
  await settle();
  return {
    table,
    set: async (path: string, conditions: FilterCondition[]) => {
      await act(async () => table.setFieldFilter(path, conditions));
      await settle();
    },
    rerender: (next: AsFiltersProps) => view.rerender(<Page {...next} />),
  };
}

it("without `fold` there is no button and no element around the fields", async () => {
  await setup({ fold: false });
  expect(paths()).toHaveLength(2);
  expect(fold()).toBeNull();
  expect(find(".as-filters-fields")).toBeNull();
});

it("says what is on, in the order it was set; a press opens the fields and folds them", async () => {
  const { set } = await setup();
  expect(lineOf(fold())).toBe("No filters");
  await set("price", [{ type: "gt", value: [20] }]);
  await set("name", eq("Tea"));
  expect(lineOf(fold())).toBe("2 filters · Price >20 · Name Tea");
  expect(fold().getAttribute("aria-label")).toBe("2 filters: Price >20; Name Tea");
  const box = find(".as-filters-fields");
  expect(fold().getAttribute("aria-controls")).toBe(box.id);
  expect([box.dataset.fold, fold().getAttribute("aria-expanded")]).toEqual(["folded", "false"]);
  await click(fold());
  expect([box.dataset.fold, fold().getAttribute("aria-expanded")]).toEqual(["open", "true"]);
  expect(fold().getAttribute("aria-label")).toBe("2 filters");
  await click(fold());
  expect(box.dataset.fold).toBe("folded");
});

it("a wide screen starts open", async () => {
  isNarrow(false);
  await setup();
  expect(fold().getAttribute("aria-expanded")).toBe("true");
});

it("a typed text and the message of a paste are there again", async () => {
  isNarrow(false);
  await setup();
  const inputs = document.querySelectorAll<HTMLInputElement>(".as-filter-field-search");
  await type(inputs[0]!, "Te");
  const paste = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(paste, { clipboardData: { getData: () => "1\n2\n" } });
  inputs[1]!.dispatchEvent(paste);
  await settle();
  await click(fold());
  await click(fold());
  expect(typed()).toBe("Te");
  const said = [...document.querySelectorAll("[role=status]")].map(lineOf);
  expect(said.join()).toContain("2 values added");
});

it("a field that filters and has no input gets one, unless the page shows it elsewhere", async () => {
  const { table, set, rerender } = await setup();
  await set("status", eq("on"));
  expect(paths()).toEqual(["Name", "Price", "Status"]);
  await act(async () => table.removeFieldFilter("status"));
  await settle();
  expect(paths()).toEqual(["Name", "Price"]);
  await rerender({ overflow: "none" });
  await set("status", eq("on"));
  expect(paths()).toEqual(["Name", "Price"]);
  expect(lineOf(fold())).toBe("1 filter · Status On sale");
});

it("held by the page: the button only asks; folding closes the popover of the other fields", async () => {
  const onFoldedChange = vi.fn();
  const { rerender } = await setup({ maxVisible: 1, folded: false, onFoldedChange });
  // Narrow, and open all the same.
  expect(find(".as-filters-fields").dataset.fold).toBe("open");
  await click(fold());
  expect(onFoldedChange.mock.calls).toEqual([[true]]);
  expect(find(".as-filters-fields").dataset.fold).toBe("open");
  await click(find(".as-filters-overflow-trigger"));
  expect(find(".as-filters-overflow")).not.toBeNull();
  await rerender({ maxVisible: 1, folded: true, onFoldedChange });
  await vi.waitFor(() => expect(find(".as-filters-overflow")).toBeNull());
  expect(find(".as-filters-fields").dataset.fold).toBe("folded");
});

it("the button of the other fields has a text for a phone, with `fold` alone", async () => {
  const { rerender } = await setup({ maxVisible: 1 });
  expect(lineOf(find(".as-filters-overflow-trigger"))).toBe("More filters");
  await rerender({ maxVisible: 1, fold: false });
  expect(lineOf(find(".as-filters-overflow-trigger"))).toBe("");
});

it("`renderFoldTrigger` replaces what is in the button", async () => {
  const { set } = await setup({
    renderFoldTrigger: ({ text, items, isFolded }) => `${text}, ${items.length}, ${isFolded}`,
  });
  await set("name", eq("Tea"));
  expect(lineOf(fold())).toBe("1 filter, 1, true");
});

it("the HTML of a server leaves the state to the styles, and the browser takes it over", async () => {
  const api = server();
  const page = (
    <AsTableRoot url={api.url} clientFactory={api.clientFactory}>
      <AsFilters fold />
    </AsTableRoot>
  );
  const container = document.body.appendChild(document.createElement("div"));
  container.innerHTML = renderToString(page);
  expect(container.innerHTML).toContain('data-fold="auto"');
  expect(container.innerHTML).not.toContain("aria-expanded");
  const error = vi.spyOn(console, "error");
  const onRecoverableError = vi.fn();
  const root = hydrateRoot(container, page, { onRecoverableError });
  await settle();
  expect(fold().dataset.fold).toBe("folded");
  expect([...error.mock.calls, ...onRecoverableError.mock.calls]).toEqual([]);
  root.unmount();
  container.remove();
});
