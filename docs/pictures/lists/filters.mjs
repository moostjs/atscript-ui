import { button, css, dialog, first } from "./helpers.mjs";

const filterBar = css(".shop-filters");
const field = (label) => (tab) =>
  tab.locator(".as-filter-field-box").filter({ has: tab.getByText(label, { exact: true }) });
const inField = (label, selector) => (tab) => field(label)(tab).locator(selector).first();
const search = first(".as-filter-field-search");

/** What the browser does with a list from the clipboard. */
function paste(input, text) {
  return input.evaluate((element, value) => {
    element.focus();
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", value);
    const event = new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true });
    if (element.dispatchEvent(event)) document.execCommand("insertText", false, value);
  }, text);
}
/** The bar as one line or open, whatever it is on this screen. */
const fold = (isFolded) => async (tab) => {
  const line = tab.locator(".as-filters-fold");
  if ((await line.getAttribute("aria-expanded")) === String(isFolded)) await line.click();
};
const idsFrom = (id, count) => Array.from({ length: count }, (_, i) => id + i).join("\n");

export const filters = {
  "filter-field": {
    page: "orders",
    crop: filterBar,
    marks: [
      { at: inField("Status", ".as-filter-field-chip"), from: "bottom" },
      { at: inField("Status", ".as-filter-field-search"), from: "bottom" },
      { at: inField("Status", ".as-filter-field-f4"), from: "bottom", arrow: true },
    ],
    phone: { props: { fields: ["status"] } },
  },
  "filter-dialog": {
    page: "orders",
    props: {
      fields: ["customerId", "status"],
      filters: {
        customerId: [
          { type: "eq", value: [103] },
          { type: "eq", value: [104] },
        ],
      },
    },
    height: 900,
    before: (tab) => inField("Customer", ".as-filter-field-f4")(tab).click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: (tab) => tab.getByRole("tab", { name: "Values" }), text: true, from: "left" },
      { at: (tab) => dialog(tab).getByPlaceholder("Search..."), from: "left" },
      { at: (tab) => dialog(tab).getByRole("checkbox").nth(3), from: "left", arrow: true },
      { at: css(".as-filter-dialog-chips-count"), text: true, from: "left" },
      { at: button("Apply"), from: "bottom", arrow: true },
    ],
    phone: { height: 740 },
  },
  "filter-paste": {
    page: "orders",
    props: { fields: ["id"], filters: {} },
    columns: 2,
    steps: [
      { before: (tab) => paste(search(tab), "1101\n1102\n110x"), crop: filterBar },
      {
        before: async (tab) => {
          await button("Undo")(tab).click();
          await search(tab).fill("");
          await paste(search(tab), idsFrom(1040, 24));
        },
        crop: filterBar,
      },
    ],
  },
  "filter-fold": {
    page: "numbers",
    props: { fold: true, country: "DE" },
    steps: [
      { before: fold(true), crop: filterBar },
      { before: fold(false), crop: filterBar },
    ],
  },
};
