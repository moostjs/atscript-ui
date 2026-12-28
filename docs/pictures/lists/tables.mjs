import { button, css, dialog, first, main, several, words } from "./helpers.mjs";

const label = (name) => (tab) =>
  tab.locator(".as-export-dialog-label").getByText(name, { exact: true });

const popup = css("[data-reka-popper-content-wrapper]");
const entry = (name) => (tab) => tab.locator(".as-preset-picker-action").filter({ hasText: name });
/** Sorts the table and keeps that as a view. */
async function saveView(tab, column, direction, name) {
  await tab.locator("thead").getByText(column).click();
  await tab.getByText(direction).click();
  await css(".as-preset-picker-trigger")(tab).click();
  await entry("Save as…")(tab).click();
  await tab.getByLabel("Name").fill(name);
  await button("Save")(tab).click();
  await css(".as-preset-picker-trigger")(tab).filter({ hasText: name }).waitFor();
}
const quickView = css(".as-quick-view");
const rowMenu = (index) => (tab) => tab.locator("tbody tr").nth(index).locator("button").last();
const content = several(
  css(".shop-actions"),
  css(".as-selection-banner"),
  css(".as-table-scroll-container"),
);
async function goOffline(tab) {
  await tab.context().setOffline(true);
  await css(".as-offline-note")(tab).waitFor();
}
const withFilters = several(
  css(".shop-filters"),
  css(".shop-actions"),
  css(".as-table-outer-wrap"),
);
const plain = {
  fields: [],
  filters: {},
  tools: "none",
  sorters: [{ field: "due", direction: "desc" }],
};

export const tables = {
  "export-dialog": {
    page: "orders",
    height: 720,
    before: (tab) => button("Export")(tab).click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: css(".as-export-dialog-count"), from: "left" },
      { at: label("File"), from: "left" },
      { at: label("Names"), from: "left" },
      { at: label("Columns"), from: "left" },
      { at: first(".as-export-dialog-file"), from: "left", shift: 40 },
    ],
    phone: { height: 735 },
  },
  "tables-calendar": {
    page: "orders",
    props: {
      fields: ["due"],
      filters: {
        due: [
          { type: "bw", value: ["today-6", "today"] },
          { type: "gte", value: ["2026-08-28"] },
        ],
      },
    },
    height: 600,
    before: (tab) => first(".as-filter-field-f4")(tab).click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: (tab) => dialog(tab).locator("select").first(), from: "left" },
      { at: words("Quick:"), text: true, from: "left" },
    ],
  },
  "tables-picker": {
    page: "orders",
    props: {
      fields: ["customerId"],
      filters: {
        customerId: [{ type: "eq", value: [104] }],
      },
    },
    before: (tab) => first(".as-filter-field-search")(tab).click(),
    focus: true,
    crop: several(css(".shop-filters"), popup),
    phone: { dialog: true, frame: false },
  },
  "tables-settings": {
    page: "orders",
    props: { tools: "settings", columns: ["id", "customerId", "due", "total"] },
    height: 720,
    before: (tab) => button("Settings")(tab).click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: (tab) => tab.getByRole("tab", { name: /^Columns/ }), from: "left" },
      { at: first(".as-orderable-list-grip"), from: "left" },
      {
        at: (tab) => dialog(tab).locator(".as-orderable-list-checkbox").last(),
        from: "left",
        arrow: true,
      },
      { at: button("Apply"), from: "bottom", arrow: true },
    ],
    phone: { height: 620 },
  },
  "tables-quick-view": {
    page: "orders",
    props: { ...plain, quick: true, columns: ["customerId", "status", "due", "total"], limit: 9 },
    before: (tab) => tab.locator("tbody").getByText("Northlight").first().click(),
    focus: true,
    crop: several(css(".as-table-scroll-container"), quickView),
    // There it comes from below.
    phone: { dialog: true, height: 600, crop: (tab) => tab.locator("body") },
    marks: [
      {
        at: (tab) => tab.locator("tbody").getByText("Northlight").first(),
        text: true,
        from: "left",
      },
      { at: css(".as-quick-view-title"), text: true, from: "left" },
      { at: css(".as-quick-view-body"), text: true, from: "left", bracket: true },
      { at: css(".as-quick-view-link"), text: true, from: "left" },
    ],
  },
  "tables-actions": {
    page: "orders",
    props: {
      ...plain,
      columns: ["customerId", "status", "total"],
      actions: true,
      selected: [1131, 1129],
      limit: 7,
    },
    before: (tab) => rowMenu(2)(tab).click(),
    focus: true,
    crop: several(main, popup),
    marks: [
      { at: css(".shop-actions button"), from: "left" },
      { at: rowMenu(2), from: "right", arrow: true },
      { at: popup, from: "right" },
    ],
    phone: {
      props: {
        ...plain,
        columns: ["customerId"],
        actions: true,
        selected: [1131, 1129],
        limit: 7,
      },
    },
  },
  "tables-reason": {
    page: "orders",
    props: {
      ...plain,
      columns: ["customerId", "status", "total"],
      actions: true,
      limit: 5,
      filters: { status: [{ type: "eq", value: ["shipped"] }] },
    },
    before: (tab) => rowMenu(1)(tab).click(),
    focus: true,
    crop: several(css(".as-table-scroll-container"), popup),
    phone: {
      props: {
        ...plain,
        columns: ["customerId", "status"],
        actions: true,
        limit: 5,
        filters: { status: [{ type: "eq", value: ["shipped"] }] },
      },
    },
  },
  "tables-all-matching": {
    page: "orders",
    props: {
      ...plain,
      columns: ["customerId", "status", "total"],
      actions: true,
      matching: true,
      selected: [],
      limit: 4,
    },
    steps: [
      { before: (tab) => tab.locator("thead").getByRole("checkbox").click(), crop: content },
      { before: (tab) => tab.getByText("Select all 132 matching").click(), crop: content },
    ],
    phone: {
      props: {
        ...plain,
        columns: ["customerId"],
        actions: true,
        matching: true,
        selected: [],
        limit: 4,
      },
    },
  },
  "tables-views": {
    page: "orders",
    props: { ...plain, fields: ["status"], views: true, limit: 8 },
    before: async (tab) => {
      await tab.locator("thead").getByText("Total").click();
      await tab.getByText("Descending").click();
      await css(".as-preset-picker-trigger")(tab).click();
    },
    focus: true,
    crop: several(css(".as-preset-picker-trigger"), popup),
    marks: [
      { at: css(".as-preset-picker-trigger"), from: "right", arrow: true },
      {
        at: (tab) => tab.locator(".as-preset-picker-section").first(),
        from: "right",
        bracket: true,
      },
      {
        at: (tab) => tab.locator(".as-preset-picker-section").nth(1),
        from: "right",
        bracket: true,
      },
      { at: several(entry("Save as…"), entry("Reset changes")), from: "right", bracket: true },
      { at: entry("Manage presets…"), from: "right" },
    ],
  },
  "tables-views-browser": {
    page: "orders",
    props: { ...plain, fields: ["status"], views: true, viewsIn: "browser" },
    before: async (tab) => {
      await saveView(tab, "Due", "Ascending", "Due first");
      await saveView(tab, "Total", "Descending", "Large orders");
      await css(".as-preset-picker-trigger")(tab).click();
    },
    focus: true,
    crop: several(css(".as-preset-picker-trigger"), popup),
    marks: [
      {
        at: (tab) => tab.locator(".as-preset-picker-section").first(),
        from: "right",
        bracket: true,
      },
      {
        at: (tab) => tab.locator(".as-preset-picker-section").nth(1),
        from: "right",
        bracket: true,
      },
      { at: entry("Save as…"), from: "right", arrow: true },
    ],
  },
  "tables-status": {
    page: "orders",
    props: {
      ...plain,
      status: true,
      limit: 8,
      filters: {
        status: [
          { type: "eq", value: ["open"] },
          { type: "eq", value: ["paid"] },
        ],
      },
      sorters: [{ field: "due", direction: "asc" }],
    },
    crop: css(".as-table-scroll-container"),
    phone: {
      props: {
        ...plain,
        status: true,
        limit: 8,
        filters: {
          status: [
            { type: "eq", value: ["open"] },
            { type: "eq", value: ["paid"] },
          ],
        },
        sorters: [{ field: "due", direction: "asc" }],
        columns: ["status", "due"],
      },
    },
  },
  "tables-offline": {
    page: "orders",
    props: {
      ...plain,
      fields: ["status"],
      columns: ["customerId", "total"],
      actions: true,
      selected: [1131, 1130],
      limit: 4,
    },
    steps: [
      { before: goOffline, crop: withFilters },
      {
        before: async (tab) => {
          await first(".as-filter-field input")(tab).fill("paid");
          await tab.getByRole("option", { name: "Paid" }).click();
          await tab.keyboard.press("Escape");
          await words("Not available offline")(tab).waitFor();
        },
        // No row is chosen any more, so there are no actions.
        crop: several(css(".shop-filters"), css(".as-table-outer-wrap")),
      },
    ],
    phone: {
      props: {
        ...plain,
        fields: ["status"],
        columns: ["customerId"],
        actions: true,
        selected: [1131, 1130],
        limit: 4,
      },
    },
  },
};
