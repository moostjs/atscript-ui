// Section 77: saved views that stay in the browser, with two real tabs, and their move to the server.
// The move writes views on the server, so it starts from the seed.

import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";
import {
  applyPickerItem,
  dialogRow,
  gotoTable,
  newRequestContext,
  openManageDialog,
  openPresetPicker,
  openSaveAsPopover,
  pickPillEnumValue,
  pillByLabel,
  resetSeed,
} from "../helpers";

test.beforeAll(resetSeed);

const LABEL = ".as-preset-picker-trigger-label";
const ITEM = ".as-preset-picker-item-label";

const open = (page: Page) => gotoTable(page, "orders-browser", { apiPath: "orders" });

/** What goes to the endpoint for saved views. The language of the user is there too (`appConf`). */
function requests(page: Page): string[] {
  const seen: string[] = [];
  page.on("request", (r) => {
    if (r.url().includes("/api/db/_presets") && !r.url().includes("type=appConf"))
      seen.push(`${r.method()} ${r.url()}`);
  });
  return seen;
}

async function saveAs(page: Page, name: string): Promise<void> {
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await popover.locator("input[type=text]").fill(name);
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  await expect(popover).toHaveCount(0);
  await expect(page.locator(LABEL)).toHaveText(name);
}

async function listed(page: Page, names: string[]): Promise<void> {
  const menu = await openPresetPicker(page);
  await expect(menu.locator(ITEM)).toHaveText(names);
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
}

test("77.1 a view is there after a reload and in a second tab, and nothing goes to a server", async ({
  page,
  context,
}) => {
  const sent = requests(page);
  await open(page);
  const second = await context.newPage();
  await open(second);
  await listed(second, ["Standard"]);

  await pickPillEnumValue(page, pillByLabel(page, "Status"), "shipped");
  await saveAs(page, "Shipped");
  // The second tab was open all the time.
  await listed(second, ["Standard", "Shipped"]);
  await applyPickerItem(second, "Shipped", { table: "orders" });
  await expect(second.locator(LABEL)).toHaveText("Shipped");

  // Both write: nothing gets lost.
  await saveAs(second, "Of the second tab");
  await saveAs(page, "Of the first tab");
  await listed(page, ["Standard", "Shipped", "Of the second tab", "Of the first tab"]);

  // Renamed, chosen as the default, and one deleted, in one go.
  const dialog = await openManageDialog(page, await openPresetPicker(page));
  await expect(dialog).not.toContainText(/share|public|owner|favorite/iu);
  const row = dialogRow(dialog, "Shipped");
  await row.locator(".as-preset-dialog-row-default").click();
  await dialogRow(dialog, "Of the first tab").locator(".as-preset-dialog-row-delete").click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await listed(second, ["Standard", "Shipped", "Of the second tab"]);

  // Deleted in one tab, still chosen in the other: that one is at "Standard" then.
  const other = await openManageDialog(page, await openPresetPicker(page));
  await dialogRow(other, "Of the second tab").locator(".as-preset-dialog-row-delete").click();
  await other.getByRole("button", { name: "Save", exact: true }).click();
  await expect(second.locator(LABEL)).toHaveText("Standard");

  await second.close();
  await page.goto("about:blank");
  await open(page);
  await expect(page.locator(LABEL)).toHaveText("Shipped");
  await expect(page).toHaveURL(/orders-browser$/u);
  expect(sent).toEqual([]);
});

test("77.2 a full storage says so in the form, and the views stay", async ({ page }) => {
  await open(page);
  await saveAs(page, "First");
  await page.evaluate(() => {
    let text = "x".repeat(1_000_000);
    while (text.length > 0) {
      try {
        localStorage.setItem(`fill-${text.length}-${Math.random()}`, text);
      } catch {
        text = text.slice(text.length / 2 + 1);
      }
    }
  });
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await popover.locator("input[type=text]").fill("Second");
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  await expect(popover.getByRole("alert")).toHaveText("This browser has no more room for presets.");
  await popover.getByRole("button", { name: "Cancel" }).click();
  await page.keyboard.press("Escape");
  await listed(page, ["Standard", "First"]);
});

test("77.3 the storage is forbidden: the table is there, the menu is not", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", {
      get() {
        throw new DOMException("denied", "SecurityError");
      },
    });
  });
  await open(page);
  await expect(page.locator("table[data-as-main-table] tbody tr").first()).toBeVisible();
  await expect(page.locator(".as-preset-picker-trigger")).toHaveCount(0);
});

test("77.4 the move to the server: every view once, with the default", async ({
  page,
  context,
}) => {
  await open(page);
  await pickPillEnumValue(page, pillByLabel(page, "Status"), "shipped");
  await saveAs(page, "Moved");
  const dialog = await openManageDialog(page, await openPresetPicker(page));
  await dialogRow(dialog, "Moved").locator(".as-preset-dialog-row-default").click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const second = await context.newPage();
  await open(second);
  const move = (at: Page) => at.getByRole("button", { name: "Move views to the server" }).click();
  await Promise.all([move(page), move(second)]);
  const said = async (at: Page) => (await at.getByTestId("moved-views").textContent()) ?? "";
  await expect
    .poll(async () => [await said(page), await said(second)].toSorted())
    .toEqual(["0 moved, 0 left", "1 moved, 0 left"]);
  await listed(page, ["Standard"]);

  const ctx = await newRequestContext("admin");
  const res = await ctx.get("/api/db/_presets/query?app=vuedemo&tableKey=orders-browser");
  const rows = (await res.json()) as { id: string; type: string; label?: string; data: object }[];
  await ctx.dispose();
  const view = rows.find((row) => row.type === "preset")!;
  expect(rows.filter((row) => row.type === "preset")).toHaveLength(1);
  expect(view).toMatchObject({
    label: "Moved",
    data: {
      content: {
        filterOps: [{ field: "status", conditions: [{ type: "eq", value: ["shipped"] }] }],
      },
    },
  });
  expect(rows.find((row) => row.type === "userConf")!.data).toMatchObject({
    defaultPresetId: view.id,
  });
});
