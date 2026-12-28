// A browser that forbids storage: every page of the demo runs, and only what needs the storage is
// missing. The same file for Vue and React. Read-only.

import { expect, test } from "../fixtures";
import { chartOf, points, startSales } from "../z-totals/sales-page";

test.beforeEach(({ page }) =>
  page.addInitScript(() => {
    for (const name of ["localStorage", "sessionStorage", "indexedDB"]) {
      Object.defineProperty(window, name, {
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    }
  }),
);

const PAGES = [
  "/",
  "/orders",
  "/orders-browser",
  "/tasks-window",
  "/chart-order",
  "/sales",
  "/sales-browser",
  "/sales-list",
  "/forms-demo",
  "/wf-demo",
  "/preferences",
  "/own-actions",
];

test("each page comes up, without an error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`${page.url()}: ${error.message}`));
  for (const path of PAGES) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
    await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
    // WebKit reports a request that the next page cuts off as an error of this one.
    await page.waitForLoadState("networkidle");
  }
  expect(errors).toEqual([]);
});

test("views in the browser: no menu for them; the chart, the filters and the export go on", async ({
  page,
}) => {
  await startSales(page, "?$snapshot", "sales-browser");
  await expect(page.locator(".as-preset-picker-trigger")).toHaveCount(0);
  const chart = chartOf(page, "month");
  await chart.locator(".as-chart-title button").click();
  await page.getByRole("menuitemradio", { name: "Channel", exact: true }).click();
  await expect(chart.locator(".as-chart-title button")).toHaveText("Revenue by channel");
  await points(chart).first().click();
  await expect(page.locator(".as-filters-fold")).toHaveText(/1 filter/u, { useInnerText: true });
  const saved = page.waitForEvent("download");
  await page.getByTestId("sales-csv").locator(".as-export-button-btn").click();
  await saved;
});
