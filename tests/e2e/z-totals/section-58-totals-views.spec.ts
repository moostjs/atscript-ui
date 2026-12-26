// Section 58: the groups and totals in saved views. It writes views, so it starts from the seed.

import { expect, test } from "../fixtures";
import { applyPickerItem, openPresetPicker, openSaveAsPopover, resetSeed } from "../helpers";
import { chip, chips, gotoSales, groupsAt, openMenu, settled } from "./sales-page";

test.beforeAll(resetSeed);

test("58.1 a view holds the groups and the totals, and brings them back", async ({ page }) => {
  await gotoSales(page);
  await page.getByRole("button", { name: "Remove Country" }).click();
  await page.getByRole("button", { name: "Remove Sold at" }).click();
  const totals = page.locator(".as-grouping-btn", { hasText: "Totals" });
  const menu = await openMenu(page, totals);
  await menu.getByRole("menuitemcheckbox", { name: "Quantity" }).click();
  await page.keyboard.press("Escape");
  await settled(page);

  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await popover.locator("input[type=text], input:not([type])").first().fill("By channel");
  const saved = page.waitForResponse(
    (r) => r.url().includes("/api/db/_presets") && r.request().method() === "POST",
  );
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  expect((await saved).ok()).toBe(true);
  await expect(popover).toHaveCount(0);

  await applyPickerItem(page, "Standard");
  await expect(chips(page)).toHaveCount(3);
  await expect(totals).toContainText("4");

  await gotoSales(page);
  await applyPickerItem(page, "By channel");
  await expect(chips(page)).toHaveCount(1);
  await expect(chip(page, "Channel")).toHaveCount(1);
  await expect(totals).toContainText("3");
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(["Partner", "Store", "Web shop"]);
});
