// Section 76: the view that the menu names after Back and Forward, and the dialog for a user who may
// not publish. It writes views, so it starts from the seed.

import type { Page } from "@playwright/test";

import { expect, test } from "../fixtures";
import {
  applyPickerItem,
  authFileFor,
  dialogRow,
  gotoTable,
  newRequestContext,
  openManageDialog,
  openPresetPicker,
  openSaveAsPopover,
  resetSeed,
} from "../helpers";

test.describe.configure({ mode: "serial" });
test.beforeAll(resetSeed);

const LABEL = ".as-preset-picker-trigger-label";
const DIRTY = ".as-preset-picker-trigger-dirty";

/** Stores a view over the API, as `role`. */
async function storeView(
  role: "admin" | "viewer",
  tableKey: string,
  view: { label: string; content: object; public?: boolean },
): Promise<void> {
  const { label, content, public: isPublic = false } = view;
  const ctx = await newRequestContext(role);
  const res = await ctx.post("/api/db/_presets", {
    data: { type: "preset", app: "vuedemo", tableKey, public: isPublic, data: { label, content } },
  });
  expect(res.ok(), `${res.status()} ${await res.text()}`).toBe(true);
  await ctx.dispose();
}

/** The menu names `label`, without a `*`. */
async function named(page: Page, label: string): Promise<void> {
  await expect(page.locator(LABEL)).toHaveText(label);
  await expect(page.locator(DIRTY)).toHaveCount(0);
}

const address = (page: Page) => decodeURIComponent(page.url());

test("76.1 each change is an entry of the history: Back and Forward name the view of then", async ({
  page,
}) => {
  await storeView("admin", "sales", {
    label: "Germany",
    content: {
      filterOps: [
        { field: "soldAt", conditions: [{ type: "eq", value: ["year"] }] },
        { field: "country", conditions: [{ type: "eq", value: ["DE"] }] },
      ],
    },
  });
  await page.goto("/sales");
  await named(page, "Standard");
  await applyPickerItem(page, "Germany");
  await expect.poll(() => address(page)).toContain("country=DE");
  await named(page, "Germany");

  await page.goBack();
  await expect.poll(() => address(page)).not.toContain("country=DE");
  await named(page, "Standard");
  await page.goForward();
  await expect.poll(() => address(page)).toContain("country=DE");
  await named(page, "Germany");
});

test("76.2 the address is replaced: a link to the table, and Back", async ({ page }) => {
  await gotoTable(page, "orders-presets", { apiPath: "orders" });
  await applyPickerItem(page, "Shipped only", { table: "orders" });
  await expect.poll(() => address(page)).toContain("status=shipped");
  await named(page, "Shipped only");

  await page.getByRole("link", { name: "Orders (presets)" }).click();
  await expect.poll(() => address(page)).not.toContain("status=shipped");
  await named(page, "Standard");
  await page.goBack();
  await expect.poll(() => address(page)).toContain("status=shipped");
  await named(page, "Shipped only");
});

test("76.3 a user who may not publish: nothing of sharing, until others share a view", async ({
  browser,
}) => {
  const ctx = await browser.newContext({ storageState: authFileFor("viewer") });
  try {
    const page = await ctx.newPage();
    const open = async () => {
      await gotoTable(page, "orders-presets", { apiPath: "orders" });
      const menu = await openPresetPicker(page);
      return openManageDialog(page, menu);
    };
    await storeView("viewer", "orders-presets", { label: "My view", content: { sorters: [] } });

    let dialog = await open();
    await expect(dialogRow(dialog, "My view")).toHaveCount(1);
    await expect(dialog).not.toContainText(/share|public|owner|favorite|\byou\b/iu);
    await expect(dialog.getByRole("searchbox")).toHaveAttribute("placeholder", "Search by name…");
    await page.keyboard.press("Escape");
    const popover = await openSaveAsPopover(page, await openPresetPicker(page));
    await expect(popover).not.toContainText(/public/iu);

    await storeView("admin", "orders-presets", {
      label: "Of the admin",
      content: { sorters: [] },
      public: true,
    });
    dialog = await open();
    const shared = dialogRow(dialog, "Of the admin");
    await expect(dialog).toContainText("Shared by others");
    await expect(dialog).not.toContainText(/public/iu);
    await expect(shared.locator(".as-preset-dialog-row-owner")).toContainText(/\S/u);
    await expect(shared.getByRole("button", { name: "Click to add to favorites" })).toBeVisible();
    await expect(dialog.locator("[class*=as-preset-dialog-row-public]")).toHaveCount(0);
  } finally {
    await ctx.close();
  }
});
