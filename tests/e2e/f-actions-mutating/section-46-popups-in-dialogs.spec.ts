// Section 46: what opens in a dialog lies above it.

import { expect, test } from "../fixtures";
import {
  addFilterPill,
  awaitActionFormReady,
  clickRowMenuItem,
  gotoTable,
  openRowActionsMenu,
} from "../helpers";
import type { Locator } from "@playwright/test";

/** The middle of an element is what a click there hits. */
const isOnTop = (element: Locator) =>
  element.evaluate((node) => {
    const { left, top, width, height } = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  });

test("46.1 the column menu of a dictionary in a filter dialog, and the dialogs it opens", async ({
  page,
}) => {
  await gotoTable(page, "products");
  const pill = await addFilterPill(page, "Color");
  await pill.locator(".as-filter-field-search").focus();
  await page.keyboard.press("F4");
  const dialogs = page.locator(".as-filter-dialog-content");
  const header = dialogs.first().locator("thead th .as-th-btn").first();
  await header.click();
  const menu = page.locator(".as-column-menu-content");
  await expect(menu).toBeVisible();
  await expect.poll(() => isOnTop(menu)).toBe(true);
  await menu.locator(".as-column-menu-item", { hasText: "Filter" }).first().click();
  await expect(menu).toHaveCount(0);
  await expect(dialogs).toHaveCount(2);
  await expect.poll(() => isOnTop(dialogs.nth(1))).toBe(true);
});

test("46.2 the list of a multi-select in the form of an action", async ({ page }) => {
  await gotoTable(page, "orders");
  const row = page
    .locator("table[data-as-main-table] tbody tr[id]")
    .filter({ hasText: /pending|paid|shipped|processing/i })
    .first();
  await clickRowMenuItem(await openRowActionsMenu(page, row), "Cancel");
  const form = await awaitActionFormReady(page);
  // Not set yet: the first click opens it.
  await form.locator(".as-no-data").click();
  await form.locator(".as-multi-select-input").click();
  const list = page.locator(".as-multi-select-content");
  await expect(list).toBeVisible();
  await expect.poll(() => isOnTop(list)).toBe(true);
  await list.locator(".as-multi-select-item", { hasText: "finance" }).click();
  await expect(form.locator(".as-multi-select-chip", { hasText: "finance" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(form).toBeVisible();
});
