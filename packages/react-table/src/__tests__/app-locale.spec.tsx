import { useState, type ReactNode } from "react";
import { AsLocaleProvider } from "@atscript/react-form";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AsAnalyticalTable,
  AsCellLocaleProvider,
  AsChart,
  AsExportButton,
  AsFilters,
  AsKpis,
  AsTable,
  AsTableRoot,
  type AsCellLocaleProviderProps,
} from "../index";
import { click, render, settle } from "./helpers";
import { salesServer } from "./sales";
import { COUNT, SUM } from "./sales-page";

afterEach(() => void vi.restoreAllMocks());

interface Given {
  /** Of `<AsLocaleProvider>`; left out: the app has none. */
  app?: string;
  cells?: Pick<AsCellLocaleProviderProps, "locale" | "timeZone">;
  /** Those of the browser, in the order of the user. */
  languages?: string[];
}

const MONTH = { field: "soldAt", period: "month" } as const;

/** All that shows numbers and dates of a table, with the export dialog open. */
async function open({ app, cells, languages = ["en-US"] }: Given) {
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);
  const { url, clientFactory } = await salesServer();
  const table = (
    <AsTableRoot
      url={url}
      clientFactory={clientFactory}
      timeZone="Europe/Berlin"
      defaultFilterFields={["soldAt", "revenue"]}
      defaultFilters={{ soldAt: [{ type: "gte", value: ["2026-01-31"] }] }}
      defaultGrouping={{ by: [MONTH, "currency"], totals: [SUM, COUNT] }}
    >
      <AsFilters />
      <AsKpis tiles={[{ total: "revenue" }]} compare={false} />
      <AsChart by={MONTH} total="score" />
      <AsAnalyticalTable />
      <AsTable />
      <AsExportButton format="xlsx" />
    </AsTableRoot>
  );
  function Page() {
    const [locale, setLocale] = useState(app);
    const inner: ReactNode = cells ? (
      <AsCellLocaleProvider {...cells}>{table}</AsCellLocaleProvider>
    ) : (
      table
    );
    return (
      <>
        <button type="button" data-switch="" onClick={() => setLocale("en-GB")} />
        {app ? <AsLocaleProvider locale={locale}>{inner}</AsLocaleProvider> : inner}
      </>
    );
  }
  const { container, unmount } = await render(<Page />);
  await vi.waitFor(() => {
    expect(container.querySelector(".as-chart")!.textContent).toMatch(/2026/);
    expect(container.querySelector(".as-analytical-table")!.textContent).toMatch(/2026/);
  });
  await settle();
  await click(container.querySelector<HTMLElement>(".as-export-button-btn")!);
  await vi.waitFor(() => expect(document.querySelector("[role=dialog]")).toBeTruthy());
  await settle();
  const toBritish = () => click(container.querySelector<HTMLElement>("[data-switch]")!);
  const text = document.body.textContent!.replaceAll(/\s+/g, " ");
  return { unmount, seen: textsOfPage(), text, toBritish };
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
  out.unmount();
  return out;
}

describe("the locale of the app is that of its tables, too", () => {
  it("in cells, chips, tiles, a chart, totals, months of groups and an export", async () => {
    const { text } = await seen({ app: "de" });
    for (const said of ["31. Jan. 2026", "März 2026", "102,00 €"]) expect(text).toContain(said);
    for (const said of ["Jan 31, 2026", "March 2026", "€102.00"]) expect(text).not.toContain(said);
  });

  it("as if it were named twice; a setting for the cells still goes first", async () => {
    const once = await seen({ app: "de" });
    expect(once.seen).toEqual((await seen({ app: "de", cells: { locale: "de" } })).seen);
    expect((await seen({ app: "de", cells: { locale: "en-GB" } })).text).toContain("31 Jan 2026");
    // Only a zone: the language is still that of the app.
    const zone = { timeZone: "Europe/Berlin" };
    expect((await seen({ app: "de", cells: zone })).seen).toEqual(once.seen);
  });

  it("with the country of the user, when the app names only a language", async () => {
    const languages = ["nl-NL", "en-GB"];
    const british = await seen({ app: "en-GB" });
    expect(british.text).toContain("31 Jan 2026");
    expect((await seen({ app: "en", languages })).seen).toEqual(british.seen);
    expect((await seen({ app: "en-US", languages })).text).toContain("Jan 31, 2026");
    const cells = { locale: "en-US" };
    expect((await seen({ app: "en", cells, languages })).text).toContain("Jan 31, 2026");
  });

  it("all of it follows a switch on the open page", async () => {
    const { unmount, seen: before, toBritish } = await open({ app: "de" });
    await toBritish();
    await settle();
    const switched = textsOfPage();
    expect(switched).not.toEqual(before);
    unmount();
    expect(switched).toEqual((await seen({ app: "en-GB" })).seen);
  });

  it("an app that names no locale has that of the browser", async () => {
    const none = await seen({});
    expect(none.text).toContain("Jan 31, 2026");
    expect(none.seen).toEqual((await seen({ cells: { locale: navigator.language } })).seen);
  });
});
