import { button, css, dialog, first, several, words } from "./helpers.mjs";

/** The button of a group, by its path as a screen reader says it. */
const group = (path) => (tab) =>
  tab.getByRole("button", { name: new RegExp(`^${path}(\\s?, show rows)?$`, "u") });
/** Its arrow, or the sign that it opens its rows. */
const toggle = (path) => (tab) => group(path)(tab).locator(".as-analytical-table-toggle");
const line = (path, index) => (tab) =>
  tab
    .locator("tbody tr")
    .filter({ has: group(path)(tab) })
    .locator(".as-analytical-table-line")
    .nth(index);

const total = (tab) => tab.locator("tfoot").getByText("Total", { exact: true });
const table = css(".as-analytical-table-scroll");
const bar = css(".as-grouping-bar-wide");
const totalsButton = (tab) => tab.getByRole("button", { name: /^Totals/ });
const menu = css(".as-grouping-menu");
const entry = (name) => (tab) =>
  menu(tab)
    .locator("[role^=menuitem]")
    .filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) });

/** Germany open, and its web shop. */
async function openGermany(tab) {
  await group("Germany")(tab).click();
  await group("Germany / Web shop")(tab).click();
  await group("Germany / Web shop / June 2026")(tab).waitFor();
}

/** The line below the rows of a group. */
const allRows = css(".as-analytical-table-note-btn");

/** The number at the end of the first column, where no margin is left for it. */
const inGroups = (name) => ({
  from: "right",
  inside: first("th.as-analytical-table-group"),
  ...(name && { at: (tab) => group(`Germany / ${name}`)(tab), text: true }),
});

export const totals = {
  "totals-table": {
    page: "sales",
    before: openGermany,
    crop: table,
    marks: [
      { at: toggle("Germany"), from: "left", arrow: true },
      { at: toggle("Germany / Web shop"), from: "left", arrow: true },
      { at: toggle("Germany / Web shop / June 2026"), from: "left", arrow: true },
      {
        at: several(line("Switzerland", 0), line("Switzerland", 1)),
        text: true,
        from: "left",
        distance: 38,
        area: true,
        phone: { distance: 22 },
      },
      { at: total, text: true, from: "left" },
    ],
    phone: { props: { totals: [{ fn: "sum", field: "revenue" }] } },
  },
  "totals-bar": {
    page: "sales",
    props: { by: ["country", "soldAt"] },
    crop: bar,
    marks: [
      { at: (tab) => tab.locator(".as-grouping-chip").last(), from: "top" },
      { at: button("Add group"), from: "top", arrow: true },
      { at: totalsButton, from: "top", arrow: true },
      { at: several(button("Open all"), button("Close all")), from: "top", bracket: true },
      { at: button("Table Settings"), from: "top", arrow: true },
    ],
    phone: {
      desktop: true,
      marks: [
        { at: (tab) => tab.locator(".as-grouping-chip").last(), from: "left", distance: 14 },
        { at: button("Add group"), from: "right", arrow: true },
        { at: totalsButton, from: "bottom", arrow: true },
        { at: several(button("Open all"), button("Close all")), from: "bottom", bracket: true },
        { at: button("Table Settings"), from: "bottom", arrow: true },
      ],
    },
  },
  "totals-list": {
    page: "sales",
    props: { by: ["country", "soldAt"] },
    before: (tab) => totalsButton(tab).click(),
    focus: true,
    crop: several(css(".as-grouping-panel")),
    marks: [
      { at: first(".as-chosen-list-grip"), from: "left" },
      { at: first(".as-stepper"), from: "top", arrow: true },
      { at: first(".as-chosen-list-btn"), from: "top", arrow: true },
      { at: css(".as-add-list"), from: "left", bracket: true },
    ],
    phone: {
      marks: [
        { at: first(".as-chosen-list-grip"), from: "top" },
        { at: first(".as-stepper"), from: "top", arrow: true },
        { at: first(".as-chosen-list-btn"), from: "top", arrow: true },
        { at: words("Add a total"), text: true, from: "right", distance: 14 },
      ],
    },
  },
  "totals-menu": {
    page: "sales",
    props: { currency: "EUR" },
    before: async (tab) => {
      await openGermany(tab);
      await tab
        .locator("thead")
        .getByRole("button", { name: /Revenue/ })
        .click();
    },
    focus: true,
    crop: several(table, css(".as-grouping-menu")),
    marks: [
      {
        at: several(entry("Largest first"), entry("Smallest first")),
        text: true,
        from: "right",
        inside: menu,
        bracket: true,
      },
      {
        at: several(entry("Sum"), entry("Different values")),
        text: true,
        from: "right",
        inside: menu,
        bracket: true,
      },
      { at: entry("Another column"), text: true, from: "right", inside: menu },
      {
        at: several(entry("Move left"), entry("Move right")),
        text: true,
        from: "right",
        inside: menu,
        bracket: true,
      },
      { at: entry("Remove"), text: true, from: "right", inside: menu },
    ],
    phone: {
      props: {
        currency: "EUR",
        totals: [
          { fn: "sum", field: "revenue" },
          { fn: "count", field: "*" },
        ],
      },
    },
  },
  "totals-rows": {
    page: "sales",
    props: { columns: ["id", "soldAt", "revenue", "parcels"] },
    height: 625,
    before: async (tab) => {
      await group("Germany")(tab).click();
      await group("Germany / Store")(tab).click();
      await group("Germany / Store / August 2026")(tab).click();
    },
    crop: dialog,
    dialog: true,
    marks: [
      { at: css(".as-group-rows-dialog-title"), text: true, from: "left" },
      { at: (tab) => tab.getByRole("button", { name: /^Columns/ }), from: "top", arrow: true },
    ],
    phone: { height: 505, props: { columns: ["id", "revenue", "parcels"] } },
  },
  "totals-inside": {
    page: "sales",
    props: {
      by: ["country", "channel"],
      totals: [
        { fn: "sum", field: "revenue" },
        { fn: "sum", field: "parcels" },
      ],
      columns: ["id", "soldAt", "revenue", "parcels"],
      groupRows: "inside",
    },
    before: async (tab) => {
      await group("Germany")(tab).click();
      await group("Germany / Web shop")(tab).click();
      await allRows(tab).waitFor();
    },
    crop: table,
    marks: [
      { at: toggle("Germany / Web shop"), from: "left", arrow: true, phone: inGroups("Web shop") },
      {
        at: first(".as-group-row-facts"),
        text: true,
        from: "left",
        phone: { ...inGroups(), at: first(".as-group-row-fact") },
      },
      { at: allRows, text: true, from: "left", phone: inGroups() },
    ],
    phone: {
      // On a phone of 390 px the table is 352 px wide: a little more than the picture.
      margin: 2,
      props: {
        by: ["country", "channel"],
        totals: [{ fn: "sum", field: "revenue" }],
        columns: ["id", "soldAt", "revenue"],
        groupRows: "inside",
        currency: "EUR",
        zoom: 0.96,
      },
    },
  },
};
