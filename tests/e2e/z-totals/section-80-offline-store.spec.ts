// Section 80: tables with rows on the device (`createOfflineStore()` of Atscript DB), which the demo
// has after `localStorage.setItem("demo-offline", "1")`. The app starts anew without its API: only the
// device has the rows then. The same file for Vue and React.

import type { Browser } from "@playwright/test";
import { type BrowserContext, expect, type Page, test } from "../fixtures";
import { authFileFor, commitPillInput, type DemoRole, gotoTable, pillByLabel } from "../helpers";
import {
  asksFor,
  gotoSales,
  groupsAt,
  kpis,
  requestsOf,
  routeOf,
  settled,
  table,
  toggle,
} from "./sales-page";

const NOTE = /^Offline, data from (.+, )?\d{1,2}:\d\d\s[AP]M$/u;
/** Not the modules in the folder `api` of the demo. */
const API = /^https?:\/\/[^/]+\/api\//u;
const noteText = (page: Page) => page.locator(".as-offline-note > :nth-child(2)");
const rows = (page: Page) => page.getByTestId("table-wrap").locator("tbody tr");
const missing = (page: Page) => page.getByText("Not available offline", { exact: true });

/** A browser with the store, signed in as `role`. */
async function open(browser: Browser, role: DemoRole) {
  const context = await browser.newContext({
    storageState: authFileFor(role),
    timezoneId: "UTC",
    locale: "en-US",
  });
  await context.addInitScript(() => localStorage.setItem("demo-offline", "1"));
  return { context, page: await context.newPage() };
}

/** What the store has: kind, table and endpoint of each entry. `*` is a whole table. */
const onDevice = (page: Page): Promise<string[]> =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const opening = indexedDB.open("atscript-offline");
        opening.onerror = () => reject(opening.error);
        opening.onsuccess = () => {
          const db = opening.result;
          const keys = db.transaction("entries").objectStore("entries").getAllKeys();
          keys.onsuccess = () => {
            db.close();
            resolve((keys.result as string[]).map((key) => key.replaceAll("\n", " ")));
          };
        };
      }),
  );
const kept = (page: Page, table: string, endpoint: string) =>
  expect
    .poll(async () =>
      (await onDevice(page)).some((key) => key.includes(`/${table} `) && key.includes(endpoint)),
    )
    .toBe(true);

/** The API is gone, with the question who is signed in; the page itself still comes. */
async function cut(context: BrowserContext): Promise<() => Promise<void>> {
  await context.route(API, (route) => route.abort("connectionrefused"));
  return () => context.unroute(API);
}

test("80.1 a table seen before is there after a new start, and follows the server when it is back", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "admin");
  await gotoTable(page, "orders");
  // The names of the codes come after the rows, and their quick view with code of its own.
  await expect(
    rows(page)
      .first()
      .getByRole("button", { name: /^Customer 1/u }),
  ).toBeVisible();
  await expect(rows(page).first()).toContainText("manager (2)");
  const first = await rows(page).first().innerText();
  await kept(page, "orders", "pages?");
  await expect(page.locator(".as-offline-note")).toHaveCount(0);

  const mend = await cut(context);
  await page.reload();
  await expect(noteText(page)).toHaveText(NOTE);
  // The names of the customers are there; the users are no table for the device.
  await expect.poll(() => rows(page).first().innerText()).toBe(first.replace("manager (2)", "2"));
  // Only what was asked before is there.
  await page.goto("/orders?$sort=-id");
  await expect(missing(page)).toBeVisible();
  await page.goto("/orders");
  await expect(noteText(page)).toHaveText(NOTE);

  // The table asks by itself whether the server is there again.
  await mend();
  await expect(page.locator(".as-offline-note")).toHaveCount(0, { timeout: 15_000 });
  await expect.poll(() => rows(page).first().innerText()).toBe(first);
  await context.close();
});

test("80.2 a whole table on the device: another search, order and filter, and then the change of somebody else", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "admin");
  await gotoTable(page, "customers");
  await kept(page, "customers", " *");
  const mend = await cut(context);
  await page.reload();
  await expect(noteText(page)).toHaveText(NOTE);
  const search = page.locator(".as-page-search-input");
  await search.fill("Customer 7");
  await expect(rows(page)).toHaveCount(1);
  await expect(rows(page).first()).toContainText("Customer 7");
  await search.fill("");
  await expect(rows(page)).not.toHaveCount(1);
  await page.locator("th").filter({ hasText: "Name" }).locator(".as-th-btn").first().click();
  await page.getByRole("menuitem", { name: /Descending/u }).click();
  await expect(rows(page).first()).toContainText("Customer 9");
  await expect(missing(page)).toHaveCount(0);

  const rename = async (name: string) => {
    const data = { id: 9, name };
    const answer = await page.request.patch("/api/db/tables/customers", { data });
    expect(answer.ok(), await answer.text()).toBe(true);
  };
  await rename("Customer 9 AG");
  try {
    await expect(rows(page).first()).not.toContainText("AG");
    await mend();
    await expect(rows(page).first()).toContainText("Customer 9 AG", { timeout: 15_000 });
    await expect(page.locator(".as-offline-note")).toHaveCount(0);
  } finally {
    await rename("Customer 9");
  }
  await context.close();
});

test("80.3 totals: tiles, charts and groups for a filter that was never asked, as the server has them", async ({
  browser,
}) => {
  const { context, page } = await open(browser, "admin");
  const online = await open(browser, "admin");
  await gotoSales(page);
  await kept(page, "sales", " *");
  await cut(context);
  await gotoSales(page);
  await gotoSales(online.page);
  const shown = async (of: Page) => {
    await commitPillInput(pillByLabel(of, "Currency"), "EUR");
    await of.keyboard.press("Escape");
    await expect(of.locator("tfoot.as-analytical-table-total")).not.toContainText("$");
    await toggle(of, "DE");
    await settled(of);
    return {
      tiles: await kpis(of).locator(".as-kpi").allInnerTexts(),
      groups: [await groupsAt(of, 0), await groupsAt(of, 1)],
      total: await table(of).locator("tfoot").innerText(),
      charts: await of.getByTestId("sales-page").locator("figure.as-chart").allInnerTexts(),
    };
  };
  expect(await shown(page)).toEqual(await shown(online.page));
  await expect(page.locator(".as-offline-note")).toHaveCount(1);
  await expect(noteText(page)).toHaveText(NOTE);
  await expect(online.page.locator(".as-offline-note")).toHaveCount(0);
  await expect(missing(page)).toHaveCount(0);
  await context.close();
  await online.context.close();
});

for (const [name, isIt, isOffline] of [
  ["everything", () => true, true],
  ["the key figures alone", asksFor.tiles, false],
] as const) {
  test(`80.6 a proxy answers 502 to ${name}: the numbers of the device, and few requests`, async ({
    browser,
  }) => {
    test.setTimeout(60_000);
    const { context, page } = await open(browser, "admin");
    await gotoSales(page);
    await kept(page, "sales", "shippingCost");
    await kept(page, "sales", "meta");
    const tiles = await kpis(page).locator(".as-kpi").allInnerTexts();
    const asked = requestsOf(page);
    const bad = routeOf(isIt);
    await context.route(bad, (route) => route.fulfill({ status: 502, body: "Bad gateway" }));
    const refresh = page.getByRole("button", { name: "Refresh" });
    await refresh.click();
    await page.waitForTimeout(15_000);
    test.info().annotations.push({ type: "requests", description: String(asked.length) });
    // Once for each part. Offline, the question after 0, 2 and 7 seconds.
    expect(asked.length).toBeLessThan(18);
    await expect(page.locator(".as-offline-note")).toHaveCount(1);
    await expect(noteText(page)).toHaveText(NOTE);
    expect(await kpis(page).locator(".as-kpi").allInnerTexts()).toEqual(tiles);
    await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);

    await context.unroute(bad);
    // A part that failed alone comes with the next refresh.
    if (!isOffline) await refresh.click();
    await expect(page.locator(".as-offline-note")).toHaveCount(0, { timeout: 15_000 });
    await settled(page);
    await context.close();
  });
}

test("80.4 two users in one browser never see the rows of each other", async ({ browser }) => {
  const { context, page } = await open(browser, "admin");
  await gotoTable(page, "customers");
  await kept(page, "customers", " *");

  // Signing out deletes all of it.
  await page.locator("nav").getByRole("button", { name: "Log out" }).click();
  await page.waitForURL(/\/login$/u);
  expect(await onDevice(page)).toEqual([]);

  // Somebody else, who has signed in without this app knowing it.
  const asViewer = await open(browser, "viewer");
  const cookies = await asViewer.context.cookies();
  await asViewer.context.close();
  const asAdmin = await open(browser, "admin");
  await gotoTable(asAdmin.page, "orders");
  await kept(asAdmin.page, "orders", "pages?");
  await asAdmin.context.clearCookies();
  await asAdmin.context.addCookies(cookies);
  await gotoTable(asAdmin.page, "customers");
  await expect(asAdmin.page.getByText(/\(viewer\)/u)).toBeVisible();
  await kept(asAdmin.page, "customers", "pages?");
  expect((await onDevice(asAdmin.page)).filter((key) => key.includes("/orders "))).toEqual([]);
  await cut(asAdmin.context);
  await asAdmin.page.goto("/orders");
  await expect(missing(asAdmin.page)).toBeVisible();
  await expect(rows(asAdmin.page).filter({ hasText: "Customer" })).toHaveCount(0);
  await context.close();
  await asAdmin.context.close();
});

// The task board has a plain controller, which names the user itself; those of the others have rights.
for (const [name, slug] of [
  ["a plain controller", "task-board"],
  ["a controller with rights", "customers"],
] as const) {
  test(`80.5 ${name}: the server alone keeps two users apart, also when the app takes the second for the first`, async ({
    browser,
  }) => {
    const { context, page } = await open(browser, "admin");
    const viewer = await open(browser, "viewer");
    const cookies = await viewer.context.cookies();
    await viewer.context.close();
    await gotoTable(page, "orders");
    // Before the page goes: what is not written then is not kept.
    await kept(page, "orders", "pages?");
    await gotoTable(page, slug);
    await kept(page, slug, "pages?");

    const me: unknown = await (await page.request.get("/api/me")).json();
    await context.route("**/api/me", (route) => route.fulfill({ json: me }));
    await context.clearCookies();
    await context.addCookies(cookies);
    await gotoTable(page, slug);
    await expect
      .poll(async () => (await onDevice(page)).filter((key) => key.includes("/orders ")))
      .toEqual([]);
    await context.unroute("**/api/me");
    await cut(context);
    await page.goto("/orders");
    await expect(missing(page)).toBeVisible();
    await context.close();
  });
}
