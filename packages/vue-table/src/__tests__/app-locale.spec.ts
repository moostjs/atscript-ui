import { mount } from "@vue/test-utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, ref, type Ref } from "vue";
import { provideAsLocale } from "@atscript/vue-form";
import AsAnalyticalTable from "../components/as-analytical-table.vue";
import AsChart from "../components/as-chart.vue";
import AsExportButton from "../components/as-export-button.vue";
import AsFilters from "../components/as-filters.vue";
import AsKpis from "../components/as-kpis.vue";
import AsTable from "../components/as-table.vue";
import AsTableRoot from "../components/as-table-root.vue";
import { provideCellLocale, type CellLocale } from "../composables/use-cell-locale";
import { cleanUp, openSalesClient, settle } from "./totals-helpers";

afterEach(() => {
  cleanUp();
  vi.restoreAllMocks();
});

interface Given {
  /** Of `provideAsLocale`; left out: the app does not call it. */
  app?: Ref<string>;
  cells?: CellLocale;
  browser?: string;
  /** Those of the browser, in the order of the user. */
  languages?: string[];
}

/** All that shows numbers and dates of a table, with the export dialog open. */
async function open({ app, cells, browser = "en-US", languages = [browser] }: Given) {
  vi.spyOn(navigator, "language", "get").mockReturnValue(browser);
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
  const { client } = await openSalesClient();
  const Page = defineComponent({
    setup() {
      if (app) provideAsLocale(() => app.value);
      if (cells) provideCellLocale(cells);
      const props = {
        url: "/sales",
        clientFactory: () => client,
        timeZone: "Europe/Berlin",
        filterFields: ["soldAt", "revenue"],
        filters: { soldAt: [{ type: "gte", value: ["2026-01-31"] }] },
        grouping: {
          by: [{ field: "soldAt", period: "month" }, "currency"],
          totals: [
            { fn: "sum", field: "revenue" },
            { fn: "count", field: "*" },
          ],
        },
      };
      return () =>
        h(AsTableRoot as never, props, () => [
          h(AsFilters),
          h(AsKpis, { tiles: [{ total: "revenue" }], compare: false } as never),
          h(AsChart, { by: { field: "soldAt", period: "month" }, total: "score" } as never),
          h(AsAnalyticalTable),
          h(AsTable),
          h(AsExportButton, { format: "xlsx" }),
        ]);
    },
  });
  const page = mount(Page, { attachTo: document.body });
  await settle();
  await page.get(".as-export-button-btn").trigger("click");
  await settle();
  return { page, seen: textsOfPage(), text: document.body.textContent!.replaceAll(/\s+/g, " ") };
}

/** Every text, and the names for a screen reader. */
function textsOfPage(): string[] {
  const out: string[] = [];
  for (const element of document.body.querySelectorAll("*")) {
    for (const name of ["aria-label", "title", "placeholder"]) {
      const text = element.getAttribute(name);
      if (text) out.push(text);
    }
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE && node.textContent!.trim()) out.push(node.textContent!);
    }
  }
  return out;
}

/** Opens a page, says what is on it and takes it away. */
async function seen(given: Given) {
  const out = await open(given);
  out.page.unmount();
  cleanUp();
  return out;
}

describe("the locale of the app is that of its tables, too", () => {
  it("in cells, chips, tiles, a chart, totals, months of groups and an export", async () => {
    const { text } = await seen({ app: ref("de") });
    for (const said of ["31. Jan. 2026", "März 2026", "27,75 ¥", "2.666 €", "28. Feb. 2026"]) {
      expect(text).toContain(said);
    }
    for (const said of ["Jan 31, 2026", "March 2026", "¥27.75", "Feb 28"])
      expect(text).not.toContain(said);
  });

  it("as if it were named twice; a setting for the cells still goes first", async () => {
    const once = await seen({ app: ref("de") });
    expect(once.seen).toEqual((await seen({ app: ref("de"), cells: { language: "de" } })).seen);
    const british = await seen({ app: ref("de"), cells: { locale: "en-GB" } });
    expect(british.text).toContain("31 Jan 2026");
    // Only a zone: the language is still that of the app.
    const zone = { timezone: "Europe/Berlin" };
    expect((await seen({ app: ref("de"), cells: zone })).seen).toEqual(once.seen);
  });

  it("with the country of the user, when the app names only a language", async () => {
    const languages = ["nl-NL", "en-GB"];
    const british = await seen({ app: ref("en-GB") });
    expect(british.text).toContain("31 Jan 2026");
    expect((await seen({ app: ref("en"), languages })).seen).toEqual(british.seen);
    expect((await seen({ app: ref("en-US"), languages })).text).toContain("Jan 31, 2026");
    const cells = { locale: "en-US" };
    expect((await seen({ app: ref("en"), cells, languages })).text).toContain("Jan 31, 2026");
  });

  it("all of it follows a switch on the open page", async () => {
    const locale = ref("de");
    const { page, seen: before } = await open({ app: locale });
    locale.value = "en-GB";
    await settle();
    const switched = textsOfPage();
    expect(switched).not.toEqual(before);
    page.unmount();
    cleanUp();
    expect(switched).toEqual((await seen({ app: ref("en-GB") })).seen);
  });

  it("an app that names no locale has that of the browser", async () => {
    const none = await seen({ browser: "de-DE" });
    expect(none.text).toContain("31. Jan. 2026");
    expect(none.seen).toEqual(
      (await seen({ cells: { language: "de-DE" }, browser: "en-US" })).seen,
    );
    expect((await seen({})).text).toContain("Jan 31, 2026");
  });
});
