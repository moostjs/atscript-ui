import { css, first, several } from "./helpers.mjs";

const byMonthAndCountry = [{ by: "soldAt" }, { by: "country" }];
const ofEachType = [
  { by: "country", type: "bars" },
  { by: "soldAt", type: "columns" },
  { by: "soldAt", type: "line", trend: true },
  { by: "country", type: "donut" },
];
const filterBar = css(".shop-filters");
const tiles = css(".as-kpis");
const charts = css(".shop-charts");
const chart = (index) => (tab) => tab.locator(".as-chart").nth(index);
const choices = (index) => (tab) => tab.getByRole("menu").getByRole("group").nth(index);
const firstTile = (selector) => (tab) => tab.locator(".as-kpi").first().locator(selector);

export const numbers = {
  kpis: {
    page: "numbers",
    props: { tiles: true },
    crop: tiles,
    marks: [
      { at: css(".as-kpis-period"), text: true, from: "left" },
      { at: firstTile(".as-kpi-amount"), text: true, from: "left" },
      { at: firstTile(".as-kpi-change"), from: "left" },
      { at: firstTile(".as-kpi-line"), from: "left" },
      {
        at: (tab) => tab.locator(".as-kpis .as-segment"),
        from: "right",
        arrow: true,
        phone: { distance: 24 },
      },
    ],
  },
  "kpis-page": {
    page: "numbers",
    props: { tiles: true, charts: byMonthAndCountry, table: true },
    crop: several(filterBar, tiles, charts, css(".as-analytical-table-scroll")),
    marks: [
      { at: filterBar, from: "left" },
      { at: first(".as-kpi"), from: "left" },
      { at: chart(0), from: "left" },
      { at: css(".as-analytical-table-scroll"), from: "left" },
    ],
    // One chart is enough where they stand below each other.
    phone: { props: { tiles: true, charts: [{ by: "soldAt" }], table: true } },
  },
  charts: { page: "numbers", props: { charts: byMonthAndCountry }, crop: charts },
  "charts-click": {
    page: "numbers",
    props: { charts: byMonthAndCountry, currency: "EUR" },
    before: (tab) => tab.getByRole("option", { name: /^Germany/ }).click(),
    crop: several(filterBar, charts),
    marks: [
      {
        at: (tab) => tab.getByRole("option", { name: /^Germany/ }),
        from: "right",
        arrow: true,
        phone: { from: "left" },
      },
      {
        at: (tab) => filterBar(tab).locator(".as-filter-field-chip").last(),
        from: "top",
        phone: { from: "right", distance: 26 },
      },
      { at: chart(0), from: "bottom", phone: { from: "left" } },
    ],
  },
  "charts-types": {
    page: "numbers",
    props: { currency: "EUR", charts: ofEachType },
    crop: charts,
    phone: { props: { currency: "EUR", charts: ofEachType, chartHeight: "10em" } },
  },
  "charts-choices": {
    page: "numbers",
    props: { choices: true, currency: "EUR" },
    before: (tab) => tab.locator(".as-chart-title-btn").click(),
    focus: true,
    crop: several(css(".as-chart"), css("[role=menu]")),
    marks: [
      { at: css(".as-chart-title-btn"), from: "left", arrow: true },
      { at: choices(0), from: "left", bracket: true },
      { at: choices(1), from: "left", bracket: true },
    ],
  },
  "charts-months": {
    page: "months",
    crop: charts,
    marks: [
      { at: chart(0), from: "top", phone: { from: "left" } },
      { at: chart(1), from: "top", phone: { from: "left" } },
    ],
  },
};
