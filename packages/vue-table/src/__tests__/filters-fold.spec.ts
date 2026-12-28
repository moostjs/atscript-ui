// @vitest-environment happy-dom
import { enableAutoUnmount, flushPromises } from "@vue/test-utils";
import type { FilterCondition } from "@atscript/ui-table";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createSSRApp, defineComponent, h, ref } from "vue";
import { renderToString } from "vue/server-renderer";
import AsFilters from "../components/as-filters.vue";
import AsTableRoot from "../components/as-table-root.vue";
import { mockColumn, mountWithTableContext } from "./helpers";

const eq = (...values: unknown[]) =>
  values.map((value) => ({ type: "eq", value: [value] }) as FilterCondition);
const columns = [
  mockColumn("name", { label: "Name", valueKind: "string" }),
  mockColumn("country", { label: "Country", valueKind: "string" }),
  mockColumn("year", { label: "Year", type: "number", valueKind: "integer" }),
];
const find = (selector: string) => document.querySelector<HTMLElement>(selector)!;
const typed = () => (find(".as-filter-field-search") as HTMLInputElement).value;
const fold = () => find(".as-filters-fold");
const lineOf = (el: Element) => el.textContent!.replace(/\s+/gu, " ").trim();
const paths = () => [...document.querySelectorAll(".as-filter-field-label")].map(lineOf);
const isNarrow = (matches: boolean) =>
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches }));

// The last one is the first to run.
afterEach(() => {
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});
enableAutoUnmount(afterEach);
beforeEach(() => isNarrow(true));

async function setup(props: Record<string, unknown> = {}, slots?: Record<string, unknown>) {
  const mounted = mountWithTableContext(AsFilters, {
    columns,
    props: { fold: true, filterFields: ["name", "year"], ...props },
    slots,
  } as never);
  await flushPromises();
  return mounted;
}

it("without `fold` there is no button and no element around the fields", async () => {
  await setup({ fold: false });
  expect(fold()).toBeNull();
  expect(find(".as-filters-fields")).toBeNull();
});

it("says what is on, in the order it was set; a press opens the fields and folds them", async () => {
  const { state } = await setup();
  expect(lineOf(fold())).toBe("No filters");
  state.setFieldFilter("year", [{ type: "gt", value: [2020] }]);
  state.setFieldFilter("name", eq("Tea"));
  await flushPromises();
  expect(lineOf(fold())).toBe("2 filters · Year >2020 · Name Tea");
  expect(fold().getAttribute("aria-label")).toBe("2 filters: Year >2020; Name Tea");
  const box = find(".as-filters-fields");
  expect(fold().getAttribute("aria-controls")).toBe(box.id);
  expect([box.dataset.fold, fold().getAttribute("aria-expanded")]).toEqual(["folded", "false"]);
  fold().click();
  await flushPromises();
  expect([box.dataset.fold, fold().getAttribute("aria-expanded")]).toEqual(["open", "true"]);
  expect(fold().getAttribute("aria-label")).toBe("2 filters");
  fold().click();
  await flushPromises();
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
  inputs[0]!.value = "Te";
  inputs[0]!.dispatchEvent(new Event("input", { bubbles: true }));
  const paste = new Event("paste", { bubbles: true, cancelable: true });
  Object.assign(paste, { clipboardData: { getData: () => "1\n2\n" } });
  inputs[1]!.dispatchEvent(paste);
  await flushPromises();
  for (let i = 0; i < 2; i++) {
    fold().click();
    await flushPromises();
  }
  expect(typed()).toBe("Te");
  const said = [...document.querySelectorAll("[role=status]")].map(lineOf);
  expect(said.join()).toContain("2 values added");
});

it("a field that filters and has no input gets one, unless the page shows it elsewhere", async () => {
  const { state, wrapper } = await setup();
  state.setFieldFilter("country", eq("DE"));
  await flushPromises();
  expect(paths()).toEqual(["Name", "Year", "Country"]);
  state.removeFieldFilter("country");
  await flushPromises();
  expect(paths()).toEqual(["Name", "Year"]);
  wrapper.unmount();
  const other = await setup({ overflow: "none" });
  other.state.setFieldFilter("country", eq("DE"));
  await flushPromises();
  expect(paths()).toEqual(["Name", "Year"]);
  expect(lineOf(fold())).toBe("1 filter · Country DE");
});

it("held by the page: the button only asks; folding closes the popover of the other fields", async () => {
  const folded = ref(false);
  const asked: boolean[] = [];
  const Host = defineComponent(
    () => () =>
      h(AsFilters, {
        fold: true,
        filterFields: ["name", "year"],
        maxVisible: 1,
        folded: folded.value,
        "onUpdate:folded": (next: boolean) => asked.push(next),
      }),
  );
  mountWithTableContext(Host, { columns });
  await flushPromises();
  // Narrow, and open all the same.
  expect(find(".as-filters-fields").dataset.fold).toBe("open");
  fold().click();
  await flushPromises();
  expect(asked).toEqual([true]);
  expect(find(".as-filters-fields").dataset.fold).toBe("open");
  find(".as-filters-overflow-trigger").click();
  await flushPromises();
  expect(find(".as-filters-overflow")).not.toBeNull();
  folded.value = true;
  await vi.waitFor(() => expect(find(".as-filters-overflow")).toBeNull());
  expect(find(".as-filters-fields").dataset.fold).toBe("folded");
});

it("the button of the other fields has a text for a phone, with `fold` alone", async () => {
  const { wrapper } = await setup({ maxVisible: 1 });
  expect(lineOf(find(".as-filters-overflow-trigger"))).toBe("More filters");
  wrapper.unmount();
  await setup({ maxVisible: 1, fold: false });
  expect(lineOf(find(".as-filters-overflow-trigger"))).toBe("");
});

it("the slot replaces what is in the button", async () => {
  const { state } = await setup(
    {},
    {
      "fold-trigger": ({ text, items, folded }: Record<string, any>) =>
        `${text}, ${items.length}, ${folded}`,
    },
  );
  state.setFieldFilter("name", eq("Tea"));
  await flushPromises();
  expect(lineOf(fold())).toBe("1 filter, 1, true");
});

it("the HTML of a server leaves the state to the styles, and the browser takes it over", async () => {
  const client = { meta: () => new Promise(() => {}) };
  const page = () =>
    createSSRApp({
      render: () =>
        h(
          AsTableRoot as never,
          { url: "/fold", clientFactory: () => client } as never,
          { default: () => h(AsFilters, { fold: true }) } as never,
        ),
    });
  const html = await renderToString(page());
  expect(html).toContain('data-fold="auto"');
  expect(html).not.toContain("aria-expanded");
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  document.body.innerHTML = `<div id="app">${html}</div>`;
  const app = page();
  app.mount("#app");
  await flushPromises();
  expect(fold().dataset.fold).toBe("folded");
  expect([...warn.mock.calls, ...error.mock.calls]).toEqual([]);
  app.unmount();
  vi.restoreAllMocks();
});
