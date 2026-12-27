import { button, css, first, form, input, main, several } from "./helpers.mjs";

const headMenu = (name) => (tab) =>
  tab.locator("thead th").filter({ hasText: name }).locator("[class*=i-as-chevron]");

const guideOrder = {
  type: "guide/what#Order",
  url: "/api/guide/orders",
  values: { total: "1249.50", due: "2026-08-28" },
};
const firstTable = {
  fields: ["status", "due"],
  filters: {},
  tools: "settings",
  pages: true,
  sorters: [{ field: "due", direction: "desc" }],
  columns: ["id", "customerId", "due", "total"],
  limit: 6,
};

const busyTable = {
  fields: ["customerId", "status"],
  filters: { status: [{ type: "eq", value: ["open"] }] },
  selected: [1109, 1101],
  columns: ["customerId", "status", "due", "total"],
  sorters: [{ field: "total", direction: "desc" }],
  tools: "settings",
  limit: 7,
};

/** The pages that somebody reads first. */
export const start = {
  what: {
    page: "form-and-table",
    props: { ...guideOrder, columns: ["total", "status", "due"] },
    crop: main,
    marks: [
      { at: (tab) => input("Total")(tab).locator(".."), from: "left" },
      { at: input("Status"), from: "left" },
      { at: headMenu("Status"), from: "top", arrow: true, phone: { from: "right" } },
    ],
    phone: { props: { ...guideOrder, columns: ["total", "status"] } },
  },
  "quick-start": {
    page: "form",
    props: { type: "guide/quick-start#Order", submit: true },
    columns: 2,
    steps: [
      { before: (tab) => button("Save")(tab).click(), crop: form },
      {
        before: async (tab) => {
          await input("Due")(tab).fill("2027-01-15");
          await button("Add line")(tab).click();
          await input("Product")(tab).fill("Teapot");
          await input("Pieces")(tab).fill("2");
        },
        crop: form,
      },
    ],
  },
  "as-file": {
    page: "form",
    props: {
      type: "guide/the-as-file#Order",
      submit: true,
      width: 540,
      values: { customerId: 101, due: "2026-08-28", total: "1249.50", status: "open" },
    },
    crop: form,
    marks: [
      { at: input("Customer"), from: "left" },
      {
        at: input("Due"),
        from: "left",
        phone: { at: several(input("Due"), input("Total")), bracket: true },
      },
      { at: input("Status"), from: "left" },
      { at: input("Note"), from: "left" },
      { at: button("Save"), from: "right" },
    ],
  },
  "forms-index": {
    page: "form",
    props: {
      type: "forms/index#Order",
      submit: true,
      width: 540,
      values: { due: "2026-08-28", total: "1249.50" },
    },
    crop: form,
  },
  "forms-first": {
    page: "form",
    props: { type: "forms/hello-world#Order", submit: true, width: 420 },
    crop: form,
    marks: [
      {
        at: (tab) => tab.locator("form").getByText("New order", { exact: true }),
        text: true,
        from: "left",
      },
      { at: input("Pieces"), from: "left" },
      { at: input("Note"), from: "left" },
      { at: button("Place the order"), from: "right" },
    ],
  },
  "tables-index": {
    page: "orders",
    props: busyTable,
    crop: main,
    phone: { props: { ...busyTable, columns: ["customerId", "total"] } },
  },
  "tables-first": {
    page: "orders",
    props: firstTable,
    crop: main,
    marks: [
      { at: css(".shop-filters"), from: "left" },
      {
        at: first(".as-filter-field-f4"),
        from: "top",
        distance: 14,
        arrow: true,
        phone: { from: "right", distance: undefined },
      },
      { at: button("Settings"), from: "right", arrow: true },
      { at: first("thead"), from: "left" },
      { at: css(".shop-pages"), from: "left" },
    ],
    phone: { props: { ...firstTable, columns: ["id", "customerId"] } },
  },
};
