// Section 66: the text of a usual app is 16 px, that of the demos 13. Our parts are sized by the text:
// at 16 px, on a screen and on a phone, no text is without a width, cut without "…" or out of reach,
// and the page does not scroll sideways. Read-only. The same file for Vue and React.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  addFilterPill,
  commitPillInput,
  configDialog,
  gotoTable,
  misfits,
  MOBILE_VIEWPORT,
  openConfigDialog,
  pillByLabel,
  setTextSize,
} from "../helpers";
import {
  chartOf,
  chosen,
  gotoSales,
  kpi,
  kpis,
  openPanel,
  points,
  totalsButton,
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
