// Section 77: saved views that stay in the browser, with two real tabs, and their move to the server.
// The move writes views on the server, so it starts from the seed. Playwright's pages have a storage
// that ends with them, as a private window has.

import type { BrowserContext, Page } from "@playwright/test";

import { expect, test } from "../fixtures";
import {
  applyPickerItem,
  authFileFor,
  dialogRow,
  gotoTable,
  MOBILE_VIEWPORT,
  newRequestContext,
  openManageDialog,
  openPresetPicker,
  openSaveAsPopover,
  pickPillEnumValue,
  pillByLabel,
  resetSeed,
} from "../helpers";
import { chartOf, points, settled, startSales } from "../z-totals/sales-page";

test.beforeAll(resetSeed);
test.afterAll(resetSeed);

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

async function clickSaveAs(page: Page, name: string) {
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  await popover.locator("input[type=text]").fill(name);
  await popover.getByRole("button", { name: "Save", exact: true }).click();
  return popover;
}

async function saveAs(page: Page, name: string): Promise<void> {
  const popover = await clickSaveAs(page, name);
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

const toServer = (page: Page) =>
  page.getByRole("button", { name: "Move views to the server" }).click();
const said = async (page: Page) => (await page.getByTestId("moved-views").textContent()) ?? "";

interface ViewRow {
  id: string;
  type: string;
  data: { label?: string; content?: object; defaultPresetId?: string };
}
async function onServer(tableKey: string): Promise<ViewRow[]> {
  const ctx = await newRequestContext("admin");
  const res = await ctx.get(`/api/db/_presets/query?app=vuedemo&tableKey=${tableKey}`);
  const rows = (await res.json()) as ViewRow[];
  await ctx.dispose();
  return rows;
}
const inBrowser = (page: Page) =>
  page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("as-table-presets:")));

test("77.4 the move to the server: every view once, on the page at once, and on the page of the server", async ({
  page,
  context,
}) => {
  await open(page);
  await expect(page.getByTestId("views-place")).toHaveText("Saved views: in this browser alone.");
  await pickPillEnumValue(page, pillByLabel(page, "Status"), "shipped");
  await saveAs(page, "Moved");
  const dialog = await openManageDialog(page, await openPresetPicker(page));
  await dialogRow(dialog, "Moved").locator(".as-preset-dialog-row-default").click();
  await dialog.getByRole("button", { name: "Save", exact: true }).click();
  await expect(dialog).toHaveCount(0);

  const second = await context.newPage();
  await open(second);
  await Promise.all([toServer(page), toServer(second)]);
  await expect
    .poll(async () => [await said(page), await said(second)].toSorted())
    .toEqual(["0 moved, 0 left", "1 moved, 0 left"]);
  expect(await inBrowser(page)).toEqual([]);

  // Without a new load: the moved view is in the menu, and the active one still. Also in the tab that
  // had nothing left to move, whichever that was.
  for (const at of [page, second]) {
    await expect(at.getByTestId("views-place")).toHaveText("Saved views: on the server.");
    await listed(at, ["Standard", "Moved"]);
    await expect(at.locator(LABEL)).toHaveText("Moved");
    await expect(at.locator(".as-preset-picker-trigger-dirty")).toHaveCount(0);
  }

  const rows = await onServer("orders");
  const view = rows.find((row) => row.type === "preset")!;
  expect(rows.filter((row) => row.type === "preset")).toHaveLength(1);
  expect(view.data).toMatchObject({
    label: "Moved",
    content: {
      filterOps: [{ field: "status", conditions: [{ type: "eq", value: ["shipped"] }] }],
    },
  });
  expect(rows.find((row) => row.type === "userConf")!.data).toMatchObject({
    defaultPresetId: view.id,
  });

  // From now on they are saved there, also by this page.
  await saveAs(page, "After the move");
  await gotoTable(second, "orders");
  await expect(second.locator(LABEL)).toHaveText("Moved");
  await listed(second, ["Standard", "Moved", "After the move"]);
  await page.reload();
  await expect(page.locator(LABEL)).toHaveText("Moved");
  await listed(page, ["Standard", "Moved", "After the move"]);
  expect(await inBrowser(page)).toEqual([]);
});

const sales = (page: Page) => startSales(page, "?$snapshot", "sales-browser");
/** The ways to `/sales-browser`, and what is done there before the first view is saved. */
const FIRST_SAVES: [string, (page: Page) => Promise<unknown>][] = [
  ["by its address", (page) => sales(page)],
  [
    "from /sales, by the menu",
    async (page) => {
      await startSales(page);
      await page.getByRole("link", { name: "Sales, views in the browser" }).click();
      await expect(page.getByTestId("views-place")).toBeVisible();
    },
  ],
  [
    "after a click in a chart, which changes the address",
    async (page) => {
      await sales(page);
      await points(chartOf(page, "country")).first().click();
      await expect(page).toHaveURL(/country=/u);
      await settled(page);
    },
  ],
  [
    "after that click and Back",
    async (page) => {
      await sales(page);
      await points(chartOf(page, "country")).first().click();
      await expect(page).toHaveURL(/country=/u);
      await page.goBack();
      await expect(page).not.toHaveURL(/country=/u);
    },
  ],
  ["while the page still loads", (page) => page.goto("/sales-browser")],
  [
    "with the user signed out in the meantime",
    async (page) => {
      await sales(page);
      await page.context().clearCookies({ name: "demo.sid" });
    },
  ],
];
// WHY: `/sales#fold-browser` lost the first view: the page had its place for views behind a `#`,
// which the first click took away.
for (const [way, come] of FIRST_SAVES) {
  test(`77.5 the first view is there after a reload: ${way}`, async ({ page, context }) => {
    const cookies = await context.cookies();
    await come(page);
    await saveAs(page, "First");
    await listed(page, ["Standard", "First"]);
    await context.addCookies(cookies);
    await page.reload();
    await listed(page, ["Standard", "First"]);
    expect(await inBrowser(page)).toHaveLength(1);
    expect(await onServer("sales")).toEqual([]);
  });
}

test("77.6 on a phone: from the start page, the first view with Enter, and the move", async ({
  browser,
}) => {
  const context: BrowserContext = await browser.newContext({
    storageState: authFileFor("admin"),
    viewport: MOBILE_VIEWPORT,
    hasTouch: true,
  });
  const page = await context.newPage();
  for (const [name, key] of [
    ["Orders, views in the browser", "orders"],
    ["Sales, views in the browser", "sales"],
  ] as const) {
    await page.goto("/");
    await page.getByRole("main").getByRole("link", { name }).tap();
    await expect(page.getByTestId("views-place")).toHaveText("Saved views: in this browser alone.");
    await page.locator(".as-preset-picker-trigger").tap();
    await page.getByRole("menuitem", { name: /^Save as/u }).tap();
    const input = page.locator(".as-preset-picker-popover input[type=text]");
    await input.fill(`Phone ${key}`);
    await input.press("Enter");
    await expect(page.locator(LABEL)).toHaveText(`Phone ${key}`);
    await page.reload();
    await listed(page, ["Standard", `Phone ${key}`]);
  }
  await page.getByRole("button", { name: "Move views to the server" }).tap();
  await expect(page.getByTestId("moved-views")).toHaveText("2 moved, 0 left");
  await expect(page.locator(".as-preset-picker-trigger")).toBeVisible();
  for (const key of ["orders", "sales"]) {
    const names = (await onServer(key)).map((row) => row.data.label);
    expect(names).toContain(`Phone ${key}`);
  }
  await context.close();
});

test("77.7 two tabs save, reload, rename, delete and move at the same time: nothing is lost, nothing is twice", async ({
  page,
  context,
}) => {
  test.slow();
  await resetSeed();
  await open(page);
  const second = await context.newPage();
  await open(second);
  const ROUNDS = 4;
  await Promise.all([
    (async () => {
      for (let round = 0; round < ROUNDS; round++) {
        await clickSaveAs(page, `A${round}`);
        // Without waiting for the menu.
        await page.reload();
        await expect(page.locator(LABEL)).toBeVisible();
      }
    })(),
    (async () => {
      for (let round = 0; round < ROUNDS; round++) await saveAs(second, `B${round}`);
    })(),
  ]);
  const all = Array.from({ length: ROUNDS }, (_, round) => [`A${round}`, `B${round}`]).flat();
  const namesAt = async (at: Page) => {
    const menu = await openPresetPicker(at);
    const names = await menu.locator(ITEM).allTextContents();
    await at.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    return names.toSorted();
  };
  expect(await namesAt(page)).toEqual([...all, "Standard"].toSorted());
  expect(await namesAt(second)).toEqual([...all, "Standard"].toSorted());

  // One tab deletes one while the other renames another one.
  const [here, there] = [
    await openManageDialog(page, await openPresetPicker(page)),
    await openManageDialog(second, await openPresetPicker(second)),
  ];
  await dialogRow(here, "A0").locator(".as-preset-dialog-row-delete").click();
  await dialogRow(there, "B0").locator(".as-preset-dialog-row-default").click();
  await Promise.all(
    [here, there].map((at) => at.getByRole("button", { name: "Save", exact: true }).click()),
  );
  await expect(here).toHaveCount(0);
  await expect(there).toHaveCount(0);

  // A view is saved while the other tab moves them.
  await Promise.all([toServer(second), clickSaveAs(page, "Late")]);
  await expect(second.getByTestId("moved-views")).toHaveText(/^\d+ moved, 0 left$/u);
  await expect(page.locator(".as-preset-picker-popover")).toHaveCount(0);
  await toServer(page);
  await expect(page.getByTestId("views-place")).toHaveText("Saved views: on the server.");
  expect(await inBrowser(page)).toEqual([]);

  const rows = await onServer("orders");
  const names = rows.flatMap((row) => (row.type === "preset" ? row.data.label! : []));
  expect(names.toSorted()).toEqual([...all.filter((name) => name !== "A0"), "Late"].toSorted());
  const chosen = rows.find((row) => row.type === "userConf")?.data.defaultPresetId;
  expect(rows.find((row) => row.id === chosen)?.data.label).toBe("B0");
  expect(await namesAt(page)).toEqual([...names, "Standard"].toSorted());
});
