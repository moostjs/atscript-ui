import type { FilterCondition } from "@atscript/ui-table";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  AsFilterField,
  AsTableRoot,
  useAsFilterField,
  useTableContext,
  type AsTableHandle,
} from "../index";
import { click, press, render, settle } from "./helpers";
import { server } from "./server";

// The list of the dialog is virtual: it needs a size to render rows.
beforeAll(() => {
  for (const [name, value] of [
    ["clientHeight", 400],
    ["offsetHeight", 40],
  ] as const) {
    Object.defineProperty(HTMLElement.prototype, name, { configurable: true, get: () => value });
  }
});

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);

/** `true` when the page took the text, not the browser. */
async function paste(element: Element, text: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(event, { clipboardData: { getData: () => text } });
  element.dispatchEvent(event);
  await settle();
  return event.defaultPrevented;
}
const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const textsOf = (selector: string) => all(selector).map((el) => el.textContent!.trim());

async function renderIn(path: string, part: "field" | "dialog" | "own") {
  const api = server();
  let table!: AsTableHandle;
  function Own() {
    const column = table.getState().allColumns.find((c) => c.path === path)!;
    const { paste: take, pasteResult } = useAsFilterField(column);
    return (
      <>
        <input
          onPaste={(e) => {
            if (take(e.clipboardData.getData("text"))) e.preventDefault();
          }}
        />
        <p role="status">{pasteResult?.message}</p>
      </>
    );
  }
  function Part() {
    table = useTableContext();
    const column = table.getState().allColumns.find((c) => c.path === path);
    if (!column) return null;
    if (part === "own") return <Own />;
    // The table has the dialog itself.
    return part === "field" ? <AsFilterField column={column} /> : null;
  }
  const page = (key: string) => (
    <AsTableRoot url={api.url} clientFactory={api.clientFactory}>
      <Part key={key} />
    </AsTableRoot>
  );
  const { rerender } = await render(page("loading"));
  await rerender(page("loaded"));
  const column = table.getState().allColumns.find((c) => c.path === path)!;
  return { table, column, filter: () => table.getState().filters[path] };
}

async function renderField(path: string) {
  const own = await renderIn(path, "field");
  const input = find(".as-filter-field-search") as HTMLInputElement;
  input.focus();
  await settle();
  return { ...own, input };
}

describe.each([
  ["text", "name", "A1\tB2\tC3\n", ["A1", "B2", "C3"]],
  ["number", "price", "1\r\n2\r\n3\r\n", [1, 2, 3]],
  ["options", "status", "On sale; off", ["on", "off"]],
])("a paste into the filter of a column of type %s", (_, path, text, values) => {
  it("adds the values, says so, and undoes it; the focus stays", async () => {
    const { input, filter } = await renderField(path);
    expect(await paste(input, text)).toBe(true);
    expect(filter()).toEqual(eq(...values));
    expect(textsOf(".as-filter-field-chip")).toHaveLength(values.length);
    expect(textsOf("[role=status]")[0]).toBe(`${values.length} values added`);
    expect(document.activeElement).toBe(input);
    await click(find(".as-filter-note-btn"));
    expect(filter()).toBeUndefined();
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-expanded")).not.toBe("true");
    expect(all(".as-filter-note-btn")).toEqual([]);
  });
});

it("one value is the browser's", async () => {
  const { input, filter } = await renderField("name");
  expect(await paste(input, "New York")).toBe(false);
  expect(filter()).toBeUndefined();
});

it("what does not fit stands in the input; Ctrl+Z puts back all", async () => {
  const { input, filter } = await renderField("price");
  await paste(input, "1\nabc\n3");
  expect(input.value).toBe("abc");
  expect(press(input, "z", { ctrlKey: true }).defaultPrevented).toBe(true);
  await settle();
  expect([input.value, filter()]).toEqual(["", undefined]);
});

it("many values are one chip, which opens the dialog", async () => {
  const { table, input } = await renderField("price");
  await paste(input, Array.from({ length: 130 }, (_, i) => i).join("\n"));
  expect(textsOf(".as-filter-field-chip-open")).toEqual(["130 values"]);
  await click(find(".as-filter-field-chip-open"));
  expect(table.getState().filterDialogColumn?.path).toBe("price");
});

it("the conditions of the dialog take a list, 20 rows of it at first", async () => {
  const { table, column, filter } = await renderIn("price", "dialog");
  table.setFieldFilter("price", eq(7));
  table.openFilterDialog(column);
  await vi.waitFor(() => expect(find(".as-filter-dialog-content input")).not.toBeNull());
  const row = ".as-filter-condition-row";
  const list = Array.from({ length: 130 }, (_, i) => i).join("\t");
  expect(await paste(find(`${row} input`), list)).toBe(true);
  expect(all(row)).toHaveLength(20);
  expect(textsOf(".as-filter-note")).toEqual(["130 values added"]);
  const more = () => all(".as-filter-add-condition")[0]!;
  expect(more().textContent).toContain("Show 100 more");
  await click(more());
  expect(all(row)).toHaveLength(120);
  expect(more().textContent).toContain("Show 10 more");
  await click(find(".as-filter-dialog-chips-more"));
  expect(all(".as-filter-dialog-chip-remove")).toHaveLength(110);
  await click(find(".as-filter-btn-apply"));
  expect(filter()).toHaveLength(130);
});

it("the search of the dialog's list picks the values", async () => {
  const { table, column, filter } = await renderIn("status", "dialog");
  table.openFilterDialog(column);
  await vi.waitFor(() => expect(find(".as-filter-dialog-content input")).not.toBeNull());
  expect(await paste(find(".as-filter-dialog-content input"), "off\nX")).toBe(true);
  expect(textsOf(".as-filter-value-help-note")[0]).toContain("X");
  await click(find(".as-filter-btn-apply"));
  expect(filter()).toEqual(eq("off"));
});

it("an input of one's own needs one line", async () => {
  const { filter } = await renderIn("price", "own");
  await paste(find("input"), "1, 2");
  expect(filter()).toEqual(eq(1, 2));
  expect(textsOf("[role=status]")).toEqual(["2 values added"]);
});
