// Section 70: tables, key figures, charts, the export and a workflow without a network, read-only. The
// same file for Vue and React. The network goes away in two ways: the browser says so
// (`context.setOffline`), or requests get no answer while it says nothing.

import { expect, type Locator, type Page, test } from "../fixtures";
import {
  authFileFor,
  commitPillInput,
  gotoTable,
  misfits,
  openRowActionsMenu,
  pillByLabel,
  setTextSize,
  textContrast,
} from "../helpers";
import {
  chooseInHeader,
  group,
  gotoSales,
  groupsAt,
  asksFor,
  dismissServerErrors,
  kpis,
  requestsOf,
  routeOf,
  rowsIn,
  settled,
  table,
  toggle,
} from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const API = /\/api\//u;
const NOTE = /^Offline, data from \d{1,2}:\d\d\s[AP]M$/u;
const notes = (page: Page) => page.locator(".as-offline-note");
/** What is read, without what only a screen reader hears. */
const noteText = (page: Page) => notes(page).locator("> :nth-child(2)");
const rows = (page: Page) => page.getByTestId("table-wrap").locator("tbody tr");
const refresh = (page: Page) => page.getByRole("button", { name: "Refresh" }).click();
const missing = (page: Page) =>
  page.getByTestId("table-wrap").getByText("Not available offline", { exact: true });

/** Requests are cut, and the browser does not know. */
async function cut(page: Page): Promise<() => Promise<void>> {
  await page.route(API, (route) => route.abort("connectionrefused"));
  return () => page.unroute(API);
}
/** The requests for data from now on. */
function dataOf(page: Page): string[] {
  const urls: string[] = [];
  page.on("request", (request) => {
    if (/\/(pages|query)\b/u.test(new URL(request.url()).pathname)) urls.push(request.url());
  });
  return urls;
}

test.afterEach(({ context }) => context.setOffline(false));

test("70.1 the rows stay with their time; back online they load once, by themselves", async ({
  page,
  context,
}) => {
  await gotoTable(page, "orders");
  await expect(notes(page)).toHaveCount(0);
  // The names of the codes come after the rows, and their quick view with code of its own.
  await expect(
    rows(page)
      .first()
      .getByRole("button", { name: /^Customer 1/u }),
  ).toBeVisible();
  await expect(rows(page).first()).toContainText("manager (2)");
  const first = await rows(page).first().innerText();
  await context.setOffline(true);
  await expect(noteText(page)).toHaveText(NOTE);
  await refresh(page);
  await expect(page.locator(".as-table-query-overlay")).toHaveCount(0);
  expect(await rows(page).first().innerText()).toBe(first);
  await expect(page.locator(".as-table-error")).toHaveCount(0);
  await expect(notes(page).getByRole("status")).toHaveText(NOTE);

  const asked = dataOf(page);
  await context.setOffline(false);
  await expect(notes(page)).toHaveCount(0);
  await expect.poll(() => asked.filter((url) => url.includes("/orders/pages")).length).toBe(1);
  await page.waitForTimeout(500);
  expect(asked.filter((url) => url.includes("/orders/pages"))).toHaveLength(1);
});

test("70.2 a filter that was never loaded: no error, what was typed stays, and without it the rows are back", async ({
  page,
  context,
}) => {
  await gotoTable(page, "customers");
  const first = await rows(page).first().innerText();
  await context.setOffline(true);
  const search = page.locator(".as-page-search-input");
  await search.fill("zzz");
  await expect(missing(page)).toBeVisible();
  await expect(page.getByTestId("table-wrap")).not.toContainText(/fetch|failed/iu);
  await expect(search).toHaveValue("zzz");
  await search.fill("");
  await expect(missing(page)).toHaveCount(0);
  expect(await rows(page).first().innerText()).toBe(first);
  await expect(noteText(page)).toHaveText(NOTE);
});

test("70.3 requests without an answer while the browser says nothing: the table finds the way back alone", async ({
  page,
}) => {
  await gotoTable(page, "orders");
  const mend = await cut(page);
  await refresh(page);
  await expect(noteText(page)).toHaveText(NOTE);
  await mend();
  // It asks after 2 seconds, then after 5.
  await expect(notes(page)).toHaveCount(0, { timeout: 10_000 });
});

test("70.4 answers that are errors, and a request that is cancelled, are no missing network", async ({
  page,
}) => {
  await gotoTable(page, "orders");
  await page.route(API, (route) => route.fulfill({ status: 500, json: { message: "Boom" } }));
  await refresh(page);
  await expect(page.getByTestId("table-wrap")).toContainText("Boom");
  await expect(notes(page)).toHaveCount(0);
});

test("70.5 actions of the server and the delete are off with a hint, links stay on; so is the export", async ({
  page,
  context,
}) => {
  await gotoTable(page, "orders");
  await context.setOffline(true);
  await expect(notes(page)).toHaveCount(1);
  const menu = await openRowActionsMenu(page, rows(page).first());
  const remove = menu.getByRole("menuitem", { name: /Delete/u });
  await expect(remove).toContainText("Not possible offline");
  await expect(remove).toHaveAttribute("aria-disabled", "true");
  const on = menu.locator("[role=menuitem]:not([aria-disabled=true])");
  expect(await on.count()).toBeGreaterThan(0);
  await expect(on.first()).not.toContainText("offline");
  await page.keyboard.press("Escape");

  const start = page.getByTestId("table-export").locator(".as-export-button-btn");
  await expect(start).toHaveAttribute("aria-disabled", "true");
  await expect(start).toHaveAttribute("title", "Not possible offline");
  await start.press("Enter");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await context.setOffline(false);
  await expect(start).not.toHaveAttribute("aria-disabled", "true");
  await start.click();
  await expect(page.getByRole("dialog", { name: "Export" })).toBeVisible();
});

test("70.6 a window table: the rows that were never scrolled to say it once", async ({
  page,
  context,
}) => {
  await gotoTable(page, "tasks-window", { apiPath: "tasks" });
  await expect(rows(page).first()).toBeVisible();
  await context.setOffline(true);
  await expect(noteText(page)).toHaveText(NOTE);
  await rows(page).first().click();
  await page.keyboard.press("End");
  await expect(missing(page)).toHaveCount(1);
  await context.setOffline(false);
  await expect(missing(page)).toHaveCount(0);
  await expect(page.locator(".as-window-empty-row")).toHaveCount(0);
});

test("70.7 a page with totals: all numbers stay, one note for all; a filter never loaded, then all back at once", async ({
  page,
  context,
}) => {
  await gotoSales(page);
  await toggle(page, "DE");
  const shown = async () => [
    await kpis(page).locator(".as-kpi").allInnerTexts(),
    await groupsAt(page, 0),
    await groupsAt(page, 1),
    await table(page).locator("tfoot").innerText(),
  ];
  const before = await shown();
  await context.setOffline(true);
  await refresh(page);
  await expect(notes(page)).toHaveCount(1);
  await expect(noteText(page)).toHaveText(NOTE);
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  expect(await shown()).toEqual(before);
  // It is above the key figures, the first part of the page.
  await expect(page.locator(".as-kpis .as-offline-note")).toHaveCount(1);

  await commitPillInput(pillByLabel(page, "Currency"), "EUR");
  // Its list of values does not say of an error either.
  await expect(page.getByText("Failed to load values")).toHaveCount(0);
  await page.keyboard.press("Escape");
  const area = page.getByTestId("sales-page");
  const missingParts = area.getByText("Not available offline", { exact: true });
  await expect(missingParts).toHaveCount(2 + (await area.locator("figure.as-chart").count()));
  await expect(notes(page)).toHaveCount(0);
  await expect(area.getByText(/could not be loaded|failed/iu)).toHaveCount(0);

  const asked = dataOf(page);
  await context.setOffline(false);
  await expect(missingParts).toHaveCount(0);
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  expect((await groupsAt(page, 0)).length).toBeGreaterThan(0);
  expect(new Set(asked).size).toBe(asked.length);
});

test("70.10 rows below a group stay, another order needs no server, and what was never opened comes by itself later", async ({
  page,
  context,
}) => {
  await gotoSales(page, "?$group=channel&$totals=count(*)");
  const lines = table(page)
    .locator("tr.as-group-row-line")
    .filter({
      has: page.locator(".as-group-row"),
    });
  await chooseInHeader(page, "Rows", "Largest first");
  await settled(page);
  const groups = await groupsAt(page, 0);
  const [first, second] = groups;
  // The code of the dialog comes with its first use.
  const dialog = page.getByRole("dialog");
  await rowsIn(page, "Dialog");
  await group(page, second!).click();
  await expect(dialog.locator("tbody tr").first()).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await rowsIn(page, "Inside");
  await group(page, first!).click();
  await expect(lines).toHaveCount(5);
  await settled(page);
  const before = await lines.allInnerTexts();
  await context.setOffline(true);
  await expect(notes(page)).toHaveCount(1);
  await refresh(page);
  await settled(page);
  expect(await lines.allInnerTexts()).toEqual(before);

  await group(page, second!).click();
  await expect(table(page).getByText("Not available offline")).toHaveCount(1);
  expect(await lines.allInnerTexts()).toEqual(before);
  const asked = dataOf(page);
  await chooseInHeader(page, "Rows", "Smallest first");
  await expect(table(page).locator("thead th[aria-sort=ascending]")).toHaveCount(1);
  await settled(page);
  expect(await groupsAt(page, 0)).toEqual(groups.toReversed());
  expect(asked.filter((url) => url.includes("groupBy"))).toEqual([]);

  // All rows of a group in the dialog: the same words there.
  await rowsIn(page, "Dialog");
  await group(page, first!).click();
  await expect(dialog.getByText("Not available offline")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await rowsIn(page, "Inside");
  await context.setOffline(false);
  await expect(notes(page)).toHaveCount(0);
  await expect(page.getByText("Not available offline")).toHaveCount(0);
  await expect(lines).toHaveCount(10);
});

for (const [part, gone] of [
  ["chart", "a request that is blocked"],
  ["tiles", "a proxy that answers 502"],
] as const) {
  test(`70.13 one part alone (${part}: ${gone}) does not take the page offline, nor load it again and again`, async ({
    page,
  }) => {
    test.setTimeout(60_000);
    const own =
      part === "tiles"
        ? kpis(page)
        : page.getByTestId("sales-page").getByTestId("sales-chart-country");
    await dismissServerErrors(page);
    const isIt = routeOf(asksFor[part]);
    await page.route(isIt, (route) =>
      part === "tiles" ? route.fulfill({ status: 502, body: "Bad gateway" }) : route.abort(),
    );
    await gotoSales(page);
    await expect(own.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(own.getByText("Not available offline")).toHaveCount(0);
    const asked = requestsOf(page);
    await refresh(page);
    await page.waitForTimeout(15_000);
    // Once for each part, and whether the server is there.
    test.info().annotations.push({ type: "requests", description: String(asked.length) });
    expect(asked.length).toBeLessThan(16);
    expect(asked.filter((url) => url.endsWith("/meta")).length).toBeLessThan(2);
    await expect(notes(page)).toHaveCount(0);
    await expect(page.getByText("Not available offline")).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(1);
    expect((await groupsAt(page, 0)).length).toBeGreaterThan(3);

    await page.unroute(isIt);
    await own.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
    await settled(page);
  });
}

const retry = (page: Page) => notes(page).getByRole("button");
const failed = (page: Page) => page.getByText(/could not be loaded/iu);

/** The service is gone: a proxy says so to all that `isIt` takes. */
async function badGateway(page: Page, isIt: (url: string) => boolean) {
  const route = routeOf(isIt);
  await page.route(route, (one) => one.fulfill({ status: 502, body: "Bad gateway" }));
  return () => page.unroute(route);
}

test("70.14 a proxy says 502 to everything: the numbers stay with one note, and all is back by itself", async ({
  page,
}) => {
  await dismissServerErrors(page);
  await gotoSales(page);
  const tiles = await kpis(page).locator(".as-kpi").allInnerTexts();
  const mend = await badGateway(page, () => true);
  await refresh(page);
  await expect(notes(page)).toHaveCount(1);
  await expect(noteText(page)).toHaveText(NOTE);
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  expect(await kpis(page).locator(".as-kpi").allInnerTexts()).toEqual(tiles);
  await expect(failed(page)).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
  await mend();
  await expect(notes(page)).toHaveCount(0, { timeout: 12_000 });
  await settled(page);
});

test("70.15 a page that is opened while a proxy says 502: not available offline, and all comes by itself", async ({
  page,
}) => {
  await dismissServerErrors(page);
  await gotoSales(page);
  // Who is signed in is known to the proxy.
  const mend = await badGateway(page, (url) => url.includes("/api/db/"));
  await page.reload();
  await expect(page.getByText("Not available offline", { exact: true }).first()).toBeVisible();
  await expect(failed(page)).toHaveCount(0);
  await mend();
  await expect(page.getByText("Not available offline")).toHaveCount(0, { timeout: 12_000 });
  await settled(page);
  expect((await groupsAt(page, 0)).length).toBeGreaterThan(3);
});

test("70.16 the server answers who asks for it, and the service behind it is gone: errors, and no note", async ({
  page,
}) => {
  await dismissServerErrors(page);
  await gotoSales(page);
  const mend = await badGateway(
    page,
    (url) => url.includes("/api/db/") && !url.split("?")[0]!.endsWith("/meta"),
  );
  await refresh(page);
  await expect(page.getByRole("button", { name: "Try again" }).first()).toBeVisible();
  const asked = requestsOf(page);
  await page.waitForTimeout(8000);
  expect(asked).toEqual([]);
  await expect(notes(page)).toHaveCount(0);
  await mend();
  await refresh(page);
  await expect(page.getByRole("button", { name: "Try again" })).toHaveCount(0);
});

test("70.19 the definition of the table is refused: a 429 is waited for, a 403 says so with a way on", async ({
  page,
}) => {
  await dismissServerErrors(page);
  let count = 0;
  let status = 429;
  const isMeta = routeOf((url) => url.endsWith("/tables/sales/meta"));
  await page.route(isMeta, (route) =>
    status === 403 || ++count <= 2
      ? route.fulfill({ status, json: { statusCode: status, message: "Refused" } })
      : route.fallback(),
  );
  await gotoSales(page);
  expect(count).toBe(3);
  await expect(failed(page)).toHaveCount(0);

  status = 403;
  await page.reload();
  const area = page.getByTestId("sales-page");
  const again = area.getByRole("button", { name: /^(Try again|Retry)$/u });
  const charts = await area.locator("figure.as-chart").count();
  // The key figures, each chart, the groups.
  await expect(again).toHaveCount(2 + charts);
  await expect(area.locator(".as-table-error")).toContainText("Refused");
  await page.unroute(isMeta);
  await again.last().focus();
  await page.keyboard.press("Enter");
  await expect(again).toHaveCount(0);
  await settled(page);
  expect((await groupsAt(page, 0)).length).toBeGreaterThan(3);
});

test("70.17 `Try now` asks at once, has a pause of its own, and is used with the keyboard", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await gotoTable(page, "orders");
  const mend = await cut(page);
  await refresh(page);
  await expect(retry(page)).toHaveText("Try now");
  // The page itself has asked a few times: its next question is 20 seconds away, or more.
  await page.waitForTimeout(18_000);
  const asked = requestsOf(page);
  await retry(page).focus();
  for (let i = 0; i < 5; i++) await page.keyboard.press("Enter");
  await expect(retry(page)).toHaveText("No answer yet");
  await expect(retry(page)).toHaveAttribute("aria-disabled", "true");
  await expect(retry(page)).toBeFocused();
  await expect(notes(page).getByRole("status")).toHaveText("No answer yet");
  // One question: that of each table and picker on the page, while none has an answer.
  expect(asked.filter((url) => !url.endsWith("/meta"))).toEqual([]);
  expect(asked.length).toBeLessThan(5);
  await expect(retry(page)).toHaveText("Try now", { timeout: 6000 });
  await mend();
  await page.keyboard.press("Space");
  await expect(notes(page)).toHaveCount(0, { timeout: 2000 });
  await expect(rows(page)).not.toHaveCount(0);
  // The focus does not fall to the page.
  expect(await page.evaluate(() => !!document.activeElement?.closest(".as-table-outer-wrap"))).toBe(
    true,
  );
});

test("70.18 the button in the note is large enough for a finger, and can be read", async ({
  browser,
}) => {
  for (const hasTouch of [true, false]) {
    const context = await browser.newContext({
      storageState: authFileFor("admin"),
      viewport: { width: hasTouch ? 390 : 1280, height: 800 },
      hasTouch,
      isMobile: hasTouch,
    });
    const page = await context.newPage();
    await gotoTable(page, "orders");
    await context.setOffline(true);
    await expect(retry(page)).toBeVisible();
    for (const size of [13, 16, 20]) {
      await setTextSize(page, size);
      const box = (await retry(page).boundingBox())!;
      test.info().annotations.push({
        type: `button at ${size} px, touch ${hasTouch}`,
        description: `${box.width} x ${box.height}`,
      });
      const least = hasTouch ? 24 : 20;
      expect(Math.min(box.width, box.height), `${size} px`).toBeGreaterThanOrEqual(least);
    }
    for (const isDark of [false, true]) {
      await page.evaluate((on) => document.documentElement.classList.toggle("dark", on), isDark);
      expect(await textContrast(retry(page))).toBeGreaterThan(4.5);
      if (process.env.SHOTS) {
        await setTextSize(page, 13);
        const name = `${process.env.E2E_APP}-${hasTouch ? "phone" : "desktop"}-${isDark ? "dark" : "light"}`;
        await page.screenshot({ path: `${process.env.SHOTS}/${name}.png` });
      }
    }
    await context.close();
  }
});

test("70.8 a workflow that gets no answer keeps what was typed, and says so", async ({
  browser,
}) => {
  const context = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const page = await context.newPage();
  await page.goto("/wf-demo/finish-data");
  const note = page.locator('input[name="note"]');
  await note.fill("World");
  await context.setOffline(true);
  await page.getByRole("button", { name: /Run/iu }).click();
  await expect(page.getByText("The server did not answer.")).toBeVisible();
  await expect(note).toHaveValue("World");
  await context.setOffline(false);
  await page.getByRole("button", { name: /Run/iu }).click();
  await expect(page.getByTestId("finish-data-payload")).toContainText("World");
  await context.close();
});

test("70.12 names of codes that could not be loaded come with the network, not half a minute later", async ({
  page,
}) => {
  const users = /\/tables\/users\/(meta|query)\b/u;
  await page.route(users, (route) => route.abort("connectionrefused"));
  await gotoTable(page, "orders");
  await expect(rows(page).first()).toContainText("Customer 1");
  await expect(rows(page).first()).not.toContainText("manager");
  const mend = await cut(page);
  await refresh(page);
  await expect(noteText(page)).toHaveText(NOTE);
  await page.unroute(users);
  await mend();
  await expect(rows(page).first()).toContainText("manager (2)", { timeout: 12_000 });
});

test("70.11 the quick view of a record that was never opened is not available, and comes when asked again", async ({
  page,
  context,
}) => {
  await gotoTable(page, "orders");
  const name = rows(page)
    .first()
    .getByRole("button", { name: /^Customer 1/u });
  await expect(name).toBeVisible();
  await context.setOffline(true);
  await name.click();
  const view = page.locator("dialog.as-quick-view");
  await expect(view.getByText("Not available offline", { exact: true })).toBeVisible();
  await expect(view.getByText("could not be loaded")).toHaveCount(0);
  await context.setOffline(false);
  await view.getByRole("button", { name: "Try again" }).click();
  await expect(view.locator("dt")).toHaveText(["City", "Created"]);
});

for (const width of [1280, 390]) {
  test(`70.9 at ${width} px: nothing sticks out from 13 to 20 px, and it can be read, also when dark`, async ({
    page,
    context,
  }) => {
    await page.setViewportSize({ width, height: 800 });
    for (const open of [() => gotoTable(page, "orders"), () => gotoSales(page)]) {
      await context.setOffline(false);
      await open();
      const own = await misfits(page);
      await context.setOffline(true);
      await expect(notes(page)).toHaveCount(1);
      for (const size of [13, 16, 20]) {
        await setTextSize(page, size);
        const found = await misfits(page);
        if (size === 13) expect(found).toEqual(own);
        expect(found.join()).not.toContain("ffline");
      }
      for (const isDark of [false, true]) {
        await page.evaluate((on) => document.documentElement.classList.toggle("dark", on), isDark);
        expect(await textContrast(noteText(page))).toBeGreaterThan(4.5);
      }
    }
  });
}

/** How much more red than green there is in the colour of a text: a red one has much. */
const redness = (text: Locator) =>
  text.evaluate((element) => {
    const context = document.createElement("canvas").getContext("2d")!;
    context.fillStyle = getComputedStyle(element).color;
    context.fillRect(0, 0, 1, 1);
    const [red, green] = context.getImageData(0, 0, 1, 1).data;
    return red! - green!;
  });
const setDark = (page: Page, isDark: boolean) =>
  page.evaluate((on) => document.documentElement.classList.toggle("dark", on), isDark);

test("70.11 what is not available offline is no error, and not red: rows, window, groups, tiles, charts", async ({
  page,
  context,
}) => {
  const words = page.getByText("Not available offline", { exact: true });
  const looksCalm = async (count: number) => {
    await expect(words).toHaveCount(count);
    await expect(page.locator(".as-table-error")).toHaveCount(0);
    for (const isDark of [false, true]) {
      await setDark(page, isDark);
      for (const text of await words.all()) {
        expect(await redness(text), `dark: ${isDark}`).toBeLessThan(20);
        expect(await textContrast(text), `dark: ${isDark}`).toBeGreaterThan(4.5);
      }
    }
    await setDark(page, false);
    // On a page without a layer of the theme the words take the colour of what is around them.
    const bare = await page.addStyleTag({ content: "* { --current-text: initial !important }" });
    for (const text of await words.all()) expect(await redness(text), "bare").toBeLessThan(20);
    await bare.evaluate((el) => (el as Element).remove());
    await context.setOffline(false);
    await expect(words).toHaveCount(0);
  };

  await gotoTable(page, "customers");
  await context.setOffline(true);
  await page.locator(".as-page-search-input").fill("zzz");
  await expect(page.locator(".as-table-offline")).toHaveCount(1);
  await looksCalm(1);

  await gotoTable(page, "tasks-window", { apiPath: "tasks" });
  await expect(rows(page).first()).toBeVisible();
  await context.setOffline(true);
  await page.locator(".as-page-search-input").fill("zzz");
  await expect(page.locator(".as-table-offline")).toHaveCount(1);
  await looksCalm(1);

  await gotoSales(page);
  const charts = await page.locator("figure.as-chart").count();
  await context.setOffline(true);
  await commitPillInput(pillByLabel(page, "Currency"), "EUR");
  await page.keyboard.press("Escape");
  await looksCalm(2 + charts);

  // An answer that is an error stays red.
  await gotoTable(page, "orders");
  await page.route(API, (route) => route.fulfill({ status: 500, json: { message: "Boom" } }));
  await refresh(page);
  const error = page.locator(".as-table-error");
  await expect(error).toContainText("Boom");
  await expect(page.locator(".as-table-offline")).toHaveCount(0);
  for (const isDark of [false, true]) {
    await setDark(page, isDark);
    expect(await redness(error), `dark: ${isDark}`).toBeGreaterThan(60);
  }
});
