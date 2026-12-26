// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import type { ColumnDef } from "@atscript/ui";
import type { FilterCondition } from "@atscript/ui-table";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { defineComponent, h } from "vue";
import AsFilterDialog from "../components/defaults/as-filter-dialog.vue";
import AsFilterField from "../components/defaults/as-filter-field.vue";
import { useAsFilterField, type UseAsFilterFieldReturn } from "../index";
import { mockColumn, mountWithTableContext } from "./helpers";

// The list of the dialog is virtual: it needs a size to render rows.
beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get: () => 400,
  });
  Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
    configurable: true,
    get: () => 40,
  });
});
// The last one is the first to run.
afterEach(() => {
  document.body.innerHTML = "";
});
enableAutoUnmount(afterEach);

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const name = mockColumn("name", { label: "Name", valueKind: "string" });
const year = mockColumn("year", { label: "Year", type: "number", valueKind: "integer" });
const status = mockColumn("status", {
  type: "enum",
  options: ["a", "b", "c"].map((key) => ({ key, label: key.toUpperCase() })),
});

/** `true` when the page took the text, not the browser. */
async function paste(element: Element, text: string) {
  const event = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(event, { clipboardData: { getData: () => text } });
  element.dispatchEvent(event);
  await flushPromises();
  return event.defaultPrevented;
}
const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const all = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)];
const textsOf = (selector: string) => all(selector).map((el) => el.textContent!.trim());

function mountField(column: ColumnDef) {
  const { state } = mountWithTableContext(AsFilterField, { columns: [column], props: { column } });
  const input = find(".as-filter-field-search") as HTMLInputElement;
  input.focus();
  return { state, input, filter: () => state.filters.value[column.path] };
}

describe.each([
  ["text", name, "A1\tB2\tC3\n", ["A1", "B2", "C3"]],
  ["number", year, "1\r\n2\r\n3\r\n", [1, 2, 3]],
  ["options", status, "A; b; C", ["a", "b", "c"]],
])("a paste into the filter of a column of type %s", (_, column, text, values) => {
  it("adds the values, says so, and undoes it; the focus stays", async () => {
    const { input, filter } = mountField(column);
    expect(await paste(input, text)).toBe(true);
    expect(filter()).toEqual(eq(...values));
    expect(textsOf(".as-filter-field-chip")).toHaveLength(3);
    expect(textsOf("[role=status]")[0]).toBe("3 values added");
    expect(document.activeElement).toBe(input);
    find(".as-filter-note-btn").click();
    await flushPromises();
    expect(filter()).toBeUndefined();
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute("aria-expanded")).not.toBe("true");
    expect(all(".as-filter-note-btn")).toEqual([]);
  });
});

it("one value is the browser's", async () => {
  const { input, filter } = mountField(name);
  expect(await paste(input, "New York")).toBe(false);
  expect(filter()).toBeUndefined();
});

it("what does not fit stands in the input; Ctrl+Z puts back all", async () => {
  const { input, filter } = mountField(year);
  await paste(input, "1\nabc\n3");
  expect(input.value).toBe("abc");
  const event = new KeyboardEvent("keydown", { key: "z", ctrlKey: true, cancelable: true });
  input.dispatchEvent(event);
  await flushPromises();
  expect(event.defaultPrevented).toBe(true);
  expect([input.value, filter()]).toEqual(["", undefined]);
});

it("many values are one chip, which opens the dialog with 20 of them", async () => {
  const { state, input } = mountField(year);
  await paste(input, Array.from({ length: 130 }, (_, i) => i).join("\n"));
  expect(textsOf(".as-filter-field-chip-open")).toEqual(["130 values"]);
  find(".as-filter-field-chip-open").click();
  expect(state.filterDialogColumn.value?.path).toBe("year");
});

it("the conditions of the dialog take a list, 20 rows of it at first", async () => {
  const { state } = mountWithTableContext(AsFilterDialog, { columns: [year] });
  state.setFieldFilter("year", eq(7));
  state.openFilterDialog(year);
  await flushPromises();
  const row = ".as-filter-condition-row";
  const list = Array.from({ length: 130 }, (_, i) => i).join("\t");
  expect(await paste(find(`${row} input`), list)).toBe(true);
  expect(all(row)).toHaveLength(20);
  expect(textsOf(".as-filter-note")).toEqual(["130 values added"]);
  const more = () => all(".as-filter-add-condition")[0]!;
  expect(more().textContent).toContain("Show 100 more");
  more().click();
  await flushPromises();
  expect(all(row)).toHaveLength(120);
  expect(more().textContent).toContain("Show 10 more");
  find(".as-filter-dialog-chips-more").click();
  await flushPromises();
  expect(all(".as-filter-dialog-chip-remove")).toHaveLength(110);
  find(".as-filter-btn-apply").click();
  await flushPromises();
  expect(state.filters.value.year).toHaveLength(130);
});

it("the search of the dialog's list picks the values", async () => {
  const { state } = mountWithTableContext(AsFilterDialog, { columns: [status] });
  state.openFilterDialog(status);
  await flushPromises();
  const search = find(
    ".as-filter-dialog-content input[type=text], .as-filter-dialog-content input",
  );
  expect(await paste(search, "A\nC\nX")).toBe(true);
  expect(textsOf(".as-filter-value-help-note")[0]).toContain("X");
  find(".as-filter-btn-apply").click();
  await flushPromises();
  expect(state.filters.value.status).toEqual(eq("a", "c"));
});

it("an input of one's own needs one line", async () => {
  let field!: UseAsFilterFieldReturn;
  const Own = defineComponent(() => {
    field = useAsFilterField(year);
    const onPaste = (event: ClipboardEvent) => {
      if (field.paste(event.clipboardData!.getData("text"))) event.preventDefault();
    };
    return () => [
      h("input", { onPaste }),
      h("p", { role: "status" }, field.pasteResult.value?.message),
    ];
  });
  const { state } = mountWithTableContext(Own, { columns: [year] });
  await paste(find("input"), "1, 2");
  expect(state.filters.value.year).toEqual(eq(1, 2));
  expect(textsOf("[role=status]")).toEqual(["2 values added"]);
});
