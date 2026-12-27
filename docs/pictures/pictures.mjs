// What is on each picture of the docs. `make.mjs` makes them, and a mark whose element is missing or that
// would cover a text ends it. The fields:
//
// - `page`: a file of `pages/`
// - `before(tab, { phone })`: what the user has done, as a Playwright test does it
// - `crop(tab)`: one or more elements that have to be on the picture. It is always as wide as all others.
// - `marks`: at most five, `{ at(tab), text, place, outline, shift, alone }`, in the order of the legend (`marks.mjs`);
//   `text` takes the text of the element, where the element is wider
// - `dialog`: a dialog stands alone, without the page behind it. `popup`: something lies over the page, with
//   its shadow. Without them, what stands around `crop` is painted over
// - `focus`, `pointer`: leave the focus or the pointer where it is, when the picture is about it
// - `steps`: the same fields two or three times, below each other
// - `phone`: what is different on a phone. Its window is as wide as a phone, and `DESKTOP` makes it wide,
//   so that the narrow picture has the same buttons as the wide one, and the same legend fits.

const DESKTOP = { window: { width: 688, height: 1000 } };
/** A dialog fills the screen of a phone. */
const phoneScreen = (height) => ({ window: { width: 342, height }, pad: 0 });

/** In the table of the sales: Germany open, and its web shop. */
async function openGermany(tab) {
  await group(tab, "Germany").click();
  await group(tab, "Germany / Web shop").click();
  await group(tab, "Germany / Web shop / June 2026").waitFor();
}

/** The row of a group, by its path as a screen reader says it. */
const group = (tab, path) =>
  tab.getByRole("button", { name: new RegExp(`^${path}(\\s?, show rows)?$`, "u") });
const rowOf = (tab, path) => tab.locator("tbody tr").filter({ has: group(tab, path) });

const table = (tab) => tab.locator(".as-analytical-table-scroll");
const dialog = (tab) => tab.getByRole("dialog");

const entry = (tab, name) =>
  tab
    .getByRole("menu")
    .getByRole(/^(Sum|Different|Largest|Smallest)/.test(name) ? "menuitemradio" : "menuitem", {
      name,
    });

const field = (tab, label) =>
  tab.locator(".as-filter-field-box").filter({ has: tab.getByText(label, { exact: true }) });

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
const filters = (tab) => tab.locator(".shop-filters");
const search = (tab) => tab.locator(".as-filter-field-search").first();
const idsFrom = (first, count) => Array.from({ length: count }, (_, i) => first + i).join("\n");

export const pictures = {
  "totals-table": {
    page: "sales",
    before: openGermany,
    crop: table,
    marks: [
      { at: (tab) => group(tab, "Germany"), place: "w", alone: true },
      { at: (tab) => group(tab, "Germany / Web shop"), place: "w", alone: true },
      { at: (tab) => group(tab, "Germany / Web shop / June 2026"), place: "w", alone: true },
      { at: (tab) => rowOf(tab, "Switzerland").locator("td").first(), place: "nw" },
      { at: (tab) => tab.locator("tfoot tr"), place: "w", alone: true },
    ],
    phone: { props: { totals: [{ fn: "sum", field: "revenue" }] } },
  },
  "totals-bar": {
    page: "sales",
    props: { by: ["country", "soldAt"] },
    crop: (tab) => tab.locator(".as-grouping-bar-wide"),
    marks: [
      { at: (tab) => tab.locator(".as-grouping-chip").last(), place: "n", alone: true },
      { at: (tab) => tab.getByRole("button", { name: "Add group" }), place: "n", alone: true },
      { at: (tab) => tab.getByRole("button", { name: /^Totals/ }), place: "n", alone: true },
      {
        at: (tab) => ["Open all", "Close all"].map((name) => tab.getByRole("button", { name })),
        place: "n",
      },
      { at: (tab) => tab.getByRole("button", { name: "Table Settings" }), place: "n", alone: true },
    ],
    phone: { ...DESKTOP },
  },
  "totals-list": {
    page: "sales",
    props: { by: ["country", "soldAt"] },
    before: (tab) => tab.getByRole("button", { name: /^Totals/ }).click(),
    crop: (tab) => [tab.locator(".as-analytical-table-wrap"), tab.locator(".as-grouping-panel")],
    popup: true,
    focus: true,
    marks: [
      {
        at: (tab) => tab.locator(".as-chosen-list-grip").first(),
        place: "n",
        outline: 6,
        alone: true,
      },
      { at: (tab) => tab.locator(".as-stepper").first(), place: "n", outline: 6, alone: true },
      {
        at: (tab) => tab.locator(".as-chosen-list-btn").first(),
        place: "n",
        outline: 6,
        alone: true,
      },
      { at: (tab) => tab.locator(".as-add-list-btn").first(), place: "w", outline: 5, alone: true },
    ],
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
    crop: (tab) => [table(tab), tab.locator(".as-grouping-menu")],
    popup: true,
    focus: true,
    marks: [
      {
        at: (tab) => ["Largest first", "Smallest first"].map((name) => entry(tab, name)),
        place: "e",
        outline: -18,
        alone: true,
      },
      {
        at: (tab) => ["Sum", "Different values"].map((name) => entry(tab, name)),
        place: "e",
        outline: -18,
        alone: true,
      },
      { at: (tab) => entry(tab, "Another column"), place: "e", outline: -18, alone: true },
      {
        at: (tab) => ["Move left", "Move right"].map((name) => entry(tab, name)),
        place: "e",
        outline: -18,
        alone: true,
      },
      { at: (tab) => entry(tab, "Remove"), place: "e", outline: -18, alone: true },
    ],
  },
  "totals-rows": {
    page: "sales",
    props: { columns: ["id", "soldAt", "country", "revenue", "parcels"] },
    window: { width: 688, height: 665 },
    before: async (tab) => {
      await group(tab, "Germany").click();
      await group(tab, "Germany / Store").click();
      await group(tab, "Germany / Store / August 2026").click();
    },
    crop: dialog,
    dialog: true,
    marks: [
      {
        at: (tab) => tab.locator(".as-group-rows-dialog-title"),
        text: true,
        place: "e",
        outline: 14,
        alone: true,
      },
      { at: (tab) => tab.getByRole("button", { name: /^Columns/ }), place: "n", alone: true },
    ],
    phone: { ...phoneScreen(545), props: { columns: ["soldAt", "revenue"] } },
  },
  "filter-field": {
    page: "orders",
    crop: filters,
    marks: [
      {
        at: (tab) => field(tab, "Status").locator(".as-filter-field-chip").first(),
        place: "s",
        outline: 9,
        alone: true,
      },
      {
        at: (tab) => field(tab, "Status").locator(".as-filter-field-search"),
        place: "s",
        alone: true,
      },
      { at: (tab) => field(tab, "Status").locator(".as-filter-field-f4"), place: "s", alone: true },
    ],
  },
  "filter-dialog": {
    page: "orders",
    props: {
      filters: {
        total: [
          { type: "bw", value: ["100", "250"] },
          { type: "gte", value: ["500"] },
        ],
      },
    },
    window: { width: 688, height: 560 },
    before: (tab) => field(tab, "Total").locator(".as-filter-field-f4").click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: (tab) => tab.locator(".as-filter-condition-select").first(), place: "n", alone: true },
      {
        at: (tab) => tab.locator(".as-filter-condition-remove").first(),
        place: "n",
        outline: 7,
        alone: true,
      },
      {
        at: (tab) => tab.locator(".as-filter-add-condition"),
        place: "e",
        outline: 14,
        alone: true,
      },
      {
        at: (tab) => tab.locator(".as-filter-dialog-chips-header > :first-child"),
        place: "e",
        outline: 14,
        alone: true,
      },
      { at: (tab) => tab.locator(".as-filter-btn-apply"), place: "n", alone: true },
    ],
    phone: phoneScreen(600),
  },
  "filter-paste": {
    page: "orders",
    props: { fields: ["id"], filters: {} },
    columns: 2,
    steps: [
      { before: (tab) => paste(search(tab), "1101\n1102\n110x"), crop: filters },
      {
        before: async (tab) => {
          await tab.getByRole("button", { name: "Undo" }).click();
          await search(tab).fill("");
          await paste(search(tab), idsFrom(1040, 24));
        },
        crop: filters,
      },
    ],
  },
  "export-dialog": {
    page: "orders",
    window: { width: 688, height: 720 },
    before: (tab) => tab.getByRole("button", { name: "Export" }).click(),
    crop: dialog,
    dialog: true,
    marks: [
      { at: (tab) => tab.locator(".as-export-dialog-count"), place: "n", outline: 7, alone: true },
      ...["File", "Names", "Columns"].map((name) => ({
        at: (tab) => tab.locator(".as-export-dialog-label").getByText(name, { exact: true }),
        text: true,
        place: "e",
        outline: 14,
        alone: true,
      })),
      { at: (tab) => tab.locator(".as-export-dialog-file").first(), place: "nw", alone: true },
    ],
    phone: phoneScreen(640),
  },
  "fields-single": { page: "fields-single", crop: (tab) => tab.locator("form") },
  "fields-several": {
    page: "fields-several",
    before: async (tab) => {
      for (const name of ["Address", "Payment"])
        await tab.locator(".as-collapsible-header").filter({ hasText: name }).click();
    },
    crop: (tab) => tab.locator("form"),
    phone: { window: { width: 342, height: 1100 } },
  },
};
