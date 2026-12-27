// Section 66: the text of a usual app is 16 px, that of the demos 13. Our parts are sized by the text:
// at 16 px, on a screen and on a phone, no text is without a width, cut without "…" or out of reach,
// and the page does not scroll sideways. Read-only. The same file for Vue and React.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  addFilterPill,
  commitPillInput,
  clickColumnHeader,
  configDialog,
  cutTexts,
  gotoTable,
  misfits,
  MOBILE_VIEWPORT,
  openConfigDialog,
  pasteText,
  pickSort,
  pillByLabel,
  setTextSize,
  sortIndicator,
  writeCell,
} from "../helpers";
import {
  chartOf,
  chosen,
  gotoSales,
  group,
  kpi,
  kpis,
  openPanel,
  points,
  totalsButton,
  rowsIn,
} from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const nameIn = (row: Locator) => row.locator(".as-chosen-list-name");
const emWide = (el: Locator) =>
  el.evaluate((e) => e.getBoundingClientRect().width / parseFloat(getComputedStyle(e).fontSize));
const isCut = (el: Locator) => el.evaluate((e) => e.scrollWidth > e.clientWidth);
/** The part of the element that its nearest box that scrolls or cuts shows. */
const sidesIn = (el: Locator, box: string) =>
  el.evaluate((e, selector) => {
    const own = e.getBoundingClientRect();
    const around = e.closest(selector)!.getBoundingClientRect();
    return { start: own.left - around.left, end: around.right - own.right };
  }, box);

for (const width of [1280, 1024, 768]) {
  test(`66.1 the settings for groups and totals at ${width} px: each name has its room`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    await gotoSales(page);
    const dialog = await openConfigDialog(page, "groups");
    const rows = chosen(dialog);
    await expect(rows).toHaveCount(7);
    for (const size of [13, 14, 16, 18, 20]) {
      await setTextSize(page, size);
      for (const row of await rows.all()) expect(await emWide(nameIn(row))).toBeGreaterThan(4.4);
      expect(await misfits(page), `at ${size} px`).toEqual([]);
      const { x, width: wide } = (await dialog.boundingBox())!;
      expect(x).toBeGreaterThan(0);
      expect(x + wide).toBeLessThan(width);
    }
  });
}

test("66.2 a long name takes one line and ends with …, the mouse shows it in full", async ({
  page,
}) => {
  await gotoSales(page);
  await setTextSize(page, 16);
  const dialog = await openConfigDialog(page, "groups");
  // Totals alone: it has no columns to speak of.
  await expect(dialog).toHaveAccessibleDescription(/^Choose the groups and totals/u);
  const row = chosen(dialog).filter({ hasText: "Revenue" });
  const height = (await row.boundingBox())!.height;
  const long = "Revenue of all sales with and without a discount";
  await nameIn(row).evaluate((el, text) => (el.textContent = text), long);
  expect((await row.boundingBox())!.height).toBe(height);
  expect(await isCut(nameIn(row))).toBe(true);
  expect(await misfits(page)).toEqual([]);
  await nameIn(row).hover();
  await expect(page.locator(".as-name-bubble")).toHaveText(long);
});

for (const width of [320, 390]) {
  test(`66.3 on a phone of ${width} px a filter stays on the screen, and a chip ends with …`, async ({
    browser,
  }) => {
    const context = await browser.newContext({
      viewport: { width, height: 800 },
      hasTouch: true,
      isMobile: true,
      locale: "en-US",
      timezoneId: "UTC",
    });
    const page = await context.newPage();
    await gotoSales(page);
    await setTextSize(page, 16);
    const pill = pillByLabel(page, "Sold at");
    await commitPillInput(pill, "2026-01-01...2026-03-31");
    const text = pill.locator(".as-filter-field-chip-text");
    await expect(text).toHaveText(/2026/u);
    await pill.locator("input").focus();
    expect(await isCut(text)).toBe(true);
    const chip = await sidesIn(pill.locator(".as-filter-field-chip"), ".as-filter-field-chips");
    expect(chip.start).toBeGreaterThanOrEqual(-1);
    expect(chip.end).toBeGreaterThanOrEqual(-1);
    const field = (await pill.boundingBox())!;
    expect(field.x).toBeGreaterThanOrEqual(0);
    expect(field.x + field.width).toBeLessThanOrEqual(width);
    expect(await misfits(page)).toEqual([]);
    await context.close();
  });
}

const SIZES = [13, 16, 20];
/** The day and the time of each month in four languages, as a cell writes them. */
const momentsOf = (page: Page) =>
  page.evaluate(() =>
    ["en-US", "de-DE", "pt-BR", "ru-RU"].flatMap((locale) => {
      const format = new Intl.DateTimeFormat(locale, {
        year: "numeric",
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
      });
      return Array.from({ length: 12 }, (_, month) =>
        format.format(new Date(2026, month, 28, 22, 48)),
      );
    }),
  );

const SCREENS = {
  "a screen": { viewport: { width: 1280, height: 800 } },
  "a phone": { viewport: MOBILE_VIEWPORT, hasTouch: true, isMobile: true },
};
for (const [name, options] of Object.entries(SCREENS)) {
  test.describe(`on ${name}`, () => {
    test.use(options);

    /** What is open does not fit: nothing. Closes it. */
    async function fits(page: Page, part: Locator, what: string) {
      await expect(part).toBeVisible();
      expect(await misfits(page), what).toEqual([]);
      await page.keyboard.press("Escape");
      await expect(part).toHaveCount(0);
    }

    test("66.4 filters, KPI tiles, charts, the panel and the settings of the totals", async ({
      page,
    }) => {
      await gotoSales(page);
      await setTextSize(page, 16);
      await expect(kpis(page).locator(".as-kpi-amount-text")).toHaveCount(4);
      for (const name of ["Revenue", "Sales"]) {
        expect(await isCut(kpi(page, name).locator(".as-kpi-name")), name).toBe(false);
      }
      await expect(points(chartOf(page, "month"))).not.toHaveCount(0);
      expect(await misfits(page)).toEqual([]);
      await fits(page, await openPanel(page, totalsButton(page)), "the panel");
      await openConfigDialog(page, "groups");
      await fits(page, configDialog(page), "the settings");
    });

    test("66.5 a table: settings, filter dialog, dropdown, menus", async ({ page }) => {
      await gotoTable(page, "users");
      await setTextSize(page, 16);
      for (const tab of ["columns", "filters", "sorters"] as const) {
        await openConfigDialog(page, tab);
        await fits(page, configDialog(page), tab);
      }
      const pill = await addFilterPill(page, "Status");
      await pill.locator(".as-filter-field-f4").click();
      await fits(page, page.locator(".as-filter-dialog-content"), "the filter dialog");
      await pill.locator("input").click();
      await expect(page.locator(".as-filter-field-dropdown")).toBeVisible();
      expect(await misfits(page), "the dropdown").toEqual([]);
    });

    test("66.6 a form with amounts, choices and errors", async ({ page }) => {
      for (const path of ["measurements", "value-help", "adornments"]) {
        await page.goto(`/forms-demo/${path}`);
        await setTextSize(page, 16);
        await page.locator("form button[type=submit]").first().click();
        expect(await misfits(page), path).toEqual([]);
      }
    });

    test("66.9 the export: its settings, the preview of each sheet, and each format", async ({
      page,
    }) => {
      const dialog = page.getByRole("dialog", { name: "Export" });
      await gotoTable(page, "orders");
      await setTextSize(page, 16);
      await page.locator("[data-testid=table-export] button").click();
      await expect(dialog.locator("tbody td").first()).toBeVisible();
      await dialog.locator(".as-export-dialog-more").click();
      for (const format of ["Excel", "CSV"]) {
        await dialog.getByRole("radio", { name: format, exact: true }).check();
        expect(await misfits(page), `orders, ${format}`).toEqual([]);
      }
      await gotoSales(page);
      await setTextSize(page, 16);
      await page.locator("[data-testid=sales-export] button").click();
      for (const tab of ["Groups", "Filters"]) {
        await dialog.getByRole("tab", { name: tab }).click();
        expect(await misfits(page), `sales, ${tab}`).toEqual([]);
      }
      await fits(page, dialog, "sales");
    });

    test("66.10 the quick view of a record", async ({ page }) => {
      const view = page.locator("dialog.as-quick-view");
      for (const path of ["orders", "products"]) {
        await gotoTable(page, path);
        await setTextSize(page, 16);
        await page.locator(".as-cell-ref-btn").first().click();
        await expect(view.locator("dd").first()).toBeVisible();
        await expect(view.locator(".as-facts-bar")).toHaveCount(0);
        await fits(page, view, path);
      }
    });

    test("66.11 a filter after a paste: many values, what does not fit, and the message below", async ({
      page,
    }) => {
      await gotoTable(page, "products");
      await setTextSize(page, 16);
      const { width } = page.viewportSize()!;
      const check = async (label: string, text: string, said: string | RegExp) => {
        const pill = await addFilterPill(page, label);
        const box = page.locator(".as-filter-field-box").filter({ has: pill });
        await pasteText(pill.locator("input"), text);
        await expect(box).toContainText(said);
        const [outer, inner] = [(await box.boundingBox())!, (await pill.boundingBox())!];
        expect(outer.x).toBeGreaterThanOrEqual(0);
        expect(outer.x + outer.width).toBeLessThanOrEqual(width);
        expect(inner.width).toBeCloseTo(outer.width, 0);
        expect(await misfits(page), label).toEqual([]);
        return pill;
      };
      const skus = Array.from({ length: 700 }, (_, i) => `SKU-${String(i).padStart(5, "0")}`);
      const pill = await check("SKU", skus.join("\n"), "Too long for the link.");
      expect(await isCut(pill.getByRole("button", { name: "700 values", exact: true }))).toBe(
        false,
      );
      await check("Price", "1\n2x\n3\n", "2 values added. 1 does not fit: 2x");
      await check("Category", "1\n2\n999\n", "1 is not in the list: 999");
    });

    test("66.12 a column has room for its header and for the usual texts of its type", async ({
      page,
    }) => {
      const orders = page.locator("table[data-as-main-table]");
      await gotoTable(page, "orders");
      await clickColumnHeader(page, "status");
      await pickSort(page, "asc");
      await expect(sortIndicator(page, "status", "asc")).toBeVisible();
      await expect(orders.locator("tbody")).toContainText("processing");
      for (const size of SIZES) {
        await setTextSize(page, size);
        expect(await cutTexts(orders, 25), `orders at ${size} px`).toEqual([]);
      }
      expect(await misfits(page)).toEqual([]);
      for (const text of await momentsOf(page)) {
        await writeCell(orders, "createdAt", text);
        expect(await cutTexts(orders, 1), text).toEqual([]);
      }

      await gotoSales(page, "?$group=channel");
      await rowsIn(page, "Dialog");
      await setTextSize(page, 16);
      expect(await misfits(page)).toEqual([]);
      await group(page, "Store").click();
      const rows = page.locator(".as-group-rows-dialog-content table");
      await expect(rows.locator("tbody tr").first()).toContainText("Store");
      await writeCell(rows, "revenue", "CHF 1,234,567.00");
      await writeCell(rows, "quantity", "1,234,567.00");
      await writeCell(rows, "parcels", "1,234,567");
      for (const size of SIZES) {
        await setTextSize(page, size);
        expect(await cutTexts(rows), `sales at ${size} px`).toEqual([]);
      }
      expect(await misfits(page)).toEqual([]);
    });
  });
}

test("66.7 what the browser draws in a control is dark in dark mode, whatever the page says", async ({
  page,
}) => {
  await page.goto("/forms-demo/dates");
  await page.addStyleTag({ content: ":root { color-scheme: normal !important }" });
  const date = page.locator("input[type=date]").first();
  const scheme = () => date.evaluate((el) => getComputedStyle(el).colorScheme);
  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  expect(await scheme()).toBe("normal");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  expect(await scheme()).toBe("dark");
});

test("66.13 the arrow of a select has the text colour of its field, whatever that of the page", async ({
  page,
}) => {
  await page.goto("/forms-demo/measurements");
  await page.addStyleTag({ content: "form { --current-text: 255 0 0; color: red }" });
  const caret = page.locator(".as-select-caret").first();
  const colors = () =>
    caret.evaluate((el) =>
      [el, el.previousElementSibling!].map((one) =>
        getComputedStyle(one).color.match(/\d+/gu)!.slice(0, 3).map(Number),
      ),
    );
  for (const dark of [false, true]) {
    await page.evaluate((on) => document.documentElement.classList.toggle("dark", on), dark);
    const [arrow, field] = await colors();
    // Their greys may be of two palettes.
    arrow!.forEach((part, i) => expect(Math.abs(part - field![i]!)).toBeLessThan(12));
  }
});

test("66.8 a number with an error keeps its red border under the mouse", async ({ page }) => {
  await page.goto("/forms-demo/measurements");
  await page.locator("form button[type=submit]").first().click();
  for (const kind of [".as-number", ".as-decimal"]) {
    const field = page.locator(`${kind}.error`).first();
    const border = () => field.evaluate((el) => getComputedStyle(el).borderTopColor);
    await expect(field).toBeVisible();
    await page.mouse.move(0, 0);
    const red = await border();
    await field.hover();
    await page.waitForTimeout(250);
    expect(await border(), kind).toBe(red);
  }
});
