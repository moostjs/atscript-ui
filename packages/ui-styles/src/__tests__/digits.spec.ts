import { createGenerator } from "unocss";
import { expect, it } from "vitest";
import { vunorShortcuts } from "vunor/theme";
import { createAsBaseUnoConfig } from "../preset";
import { allShortcuts, defineShortcuts, mergeVunorShortcuts } from "../index";

/** Where a number stands, and the selector it is written with. */
const PLACES = {
  "as-cell-number": ".as-cell-number",
  "as-cell-decimal": ".as-cell-decimal",
  "as-default-field": ".as-default-field input[type=number]",
  "as-number-input": ".as-number-input",
  "as-exact-number": ".as-exact-number",
  "as-decimal-integer": ".as-decimal-integer",
  "as-decimal-sep": ".as-decimal-sep",
  "as-decimal-decimal": ".as-decimal-decimal",
  "as-ref-item-id": ".as-ref-item-id",
  "as-field-label-index": ".as-field-label-index",
  "as-collapsible-title-index": ".as-collapsible-title-index",
  "as-collapsible-error-badge": ".as-collapsible-error-badge",
  "as-filter-input": ".as-filter-input:is([type=number],[inputmode=numeric],[inputmode=decimal])",
  "as-filters-overflow-badge": ".as-filters-overflow-badge",
  "as-filter-dialog-chips-count": ".as-filter-dialog-chips-count",
  "as-column-menu-item-badge": ".as-column-menu-item-badge",
  "as-config-tab-count": ".as-config-tab-count",
  "as-config-tab-summary-count-num": ".as-config-tab-summary-count-num",
  "as-config-field-count": ".as-config-field-count",
  "as-sorter-index": ".as-sorter-index",
  "as-preset-dialog-counter": ".as-preset-dialog-counter",
  "as-export-dialog-cell-number": ".as-export-dialog-cell-number",
  "as-facts-number": ".as-facts-number",
  "as-kpi-amount-text": ".as-kpi-amount-text",
  "as-kpi-change": ".as-kpi-change>.as-status-badge",
  "as-chart-value-amount": ".as-chart-value-amount",
  "as-chart-bar-amount": ".as-chart-bar-amount",
  "as-chart-legend-amount": ".as-chart-legend-amount",
  "as-chart-legend-part": ".as-chart-legend-part",
  "as-chart-hole-amount": ".as-chart-hole-amount",
  "as-chart-ticks": ".as-chart-ticks",
  "as-page-pill": ".as-page-pill",
  "as-page-selection-count": ".as-page-selection-count",
};

/** Code, keys and small capitals: no numbers. */
const NO_NUMBERS = [
  "as-cell-json-pre",
  "as-cell-json-trigger",
  "as-column-menu-item-hint",
  "as-column-menu-label",
  "as-copy-input",
  "as-copy-lines",
  "as-export-dialog-csv",
  "as-export-dialog-csv-more",
  "as-kbd",
  "as-no-data-text",
  "as-page-header-eyebrow",
  "as-qr-code-secret",
  "as-vh-empty-code",
];

/** The declarations of each selector outside of a media query, in the order they are written. */
async function rulesOf(changes: Parameters<typeof defineShortcuts>[0], names: string[]) {
  const uno = await createGenerator({
    ...createAsBaseUnoConfig(),
    shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, defineShortcuts(changes)]))],
  });
  const { css } = await uno.generate(names.join(" "), { preflights: false });
  const rules = new Map<string, string>();
  for (const [, selectors, body] of css.matchAll(/^((?:[^{}\n]+,\n)*[^{}\n@]+)\{([^{}]*)\}$/gm)) {
    for (const one of selectors!.split(",\n")) rules.set(one, (rules.get(one) ?? "") + body);
  }
  return (selector: string) => {
    const body = rules.get(selector);
    if (!body) throw new Error(`no rule for ${selector}`);
    const last = (name: string) => {
      const all = [...body.matchAll(new RegExp(`(?:^|;)${name}:([^;]*)`, "g"))].map((m) => m[1]!);
      return all.findLast((value) => value.includes("!important")) ?? all.at(-1);
    };
    return last;
  };
}

it("each number has the font of the page, until the app sets --as-digits-font", async () => {
  const rule = await rulesOf({}, Object.keys(PLACES));
  for (const selector of Object.values(PLACES)) {
    const last = rule(selector);
    expect([selector, last("font-family")]).toEqual([selector, "var(--as-digits-font,inherit)"]);
    expect(last("--un-numeric-spacing")).toBe("tabular-nums");
  }
});

it("an app that overrides as-digits changes them all: font, letter spacing and weight", async () => {
  const changes = { "as-digits": "font-mono !tracking-wide !font-500" };
  const rule = await rulesOf(changes, Object.keys(PLACES));
  for (const selector of Object.values(PLACES)) {
    const last = rule(selector);
    expect([selector, last("font-family")]).toEqual([selector, expect.stringMatching(/^ui-mono/)]);
    expect(last("letter-spacing")).toBe("0.025em !important");
    expect(last("font-weight")).toBe("500 !important");
  }
});

it("the code font is left where no number stands", () => {
  const withCodeFont = Object.entries(allShortcuts)
    .filter(
      ([name, value]) => name.startsWith("as-") && JSON.stringify(value).includes("font-mono"),
    )
    .map(([name]) => name);
  expect(withCodeFont.toSorted()).toEqual(NO_NUMBERS);
});
