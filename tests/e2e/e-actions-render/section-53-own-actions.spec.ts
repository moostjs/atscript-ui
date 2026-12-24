// The row actions a page adds itself (`rowActions.extra`), in the menu of a row, as its only
// action, and in the toolbar for the selected row: where a click on each GOES.
// The pages: `packages/vue-demo/src/client/pages/own-actions.vue`, `react-demo/src/pages/own-actions.tsx`.

import { expect, test, type Locator, type Page } from "../fixtures";

const OUTSIDE = "https://outside.test/";

/** The first customer: where the actions of its row are, and what its links lead to. */
async function openPage(page: Page, side: "menu" | "button" | "browser") {
  await page
    .context()
    .route(`${OUTSIDE}**`, (route) =>
      route.fulfill({ contentType: "text/html", body: "<h1>Outside</h1>" }),
    );
  await page.goto("/own-actions");
  const table = page.getByTestId(`actions-${side}`);
  const row = table.locator("tbody tr").first();
  await expect(row.locator(".as-row-actions-more, .as-row-actions-btn")).toBeVisible();
  // Lost when the browser loads a page.
  await page.evaluate(() => Object.assign(window, { isSamePage: true }));
  return { table, row };
}

/** The item of a menu: of the first row, or of the toolbar for it. */
async function openItem(page: Page, where: "row" | "toolbar", name: string): Promise<Locator> {
  const { table, row } = await openPage(page, "menu");
  if (where === "row") {
    await row.locator(".as-row-actions-more").click();
  } else {
    await row.getByRole("checkbox").click();
    await table.locator(".as-table-actions-more").click();
  }
  return page.getByRole("menuitem", { name, exact: true });
}

async function isAtEditPage(page: Page, href: string) {
  await page.waitForURL((url) => url.pathname === href);
  await expect(page.getByRole("heading", { name: "Edit customers #" })).toBeVisible();
  expect(await page.evaluate(() => "isSamePage" in window)).toBe(true);
}
const EDIT = /^\/customers\/[^/]+\/edit$/u;

for (const where of ["row", "toolbar"] as const) {
  test.describe(`Section 53 — own actions in the menu of the ${where}`, () => {
    for (const [how, choose] of [
      ["a click", (item: Locator) => item.click()],
      ["Enter", (item: Locator) => item.press("Enter")],
      ["Space", (item: Locator) => item.press(" ")],
    ] as const) {
      test(`a link: ${how} goes there within the app`, async ({ page }) => {
        const item = await openItem(page, where, "Open");
        await expect(item).toHaveAttribute("href", EDIT);
        const href = (await item.getAttribute("href"))!;
        await choose(item);
        await isAtEditPage(page, href);
      });
    }

    test("a link that asks first", async ({ page }) => {
      const item = await openItem(page, where, "Ask and open");
      await item.click();
      await expect(page.locator(".as-confirm-dialog-content")).toBeVisible();
      expect(new URL(page.url()).pathname).toBe("/own-actions");
      await page.locator(".as-confirm-dialog-confirm").click();
      await page.waitForURL((url) => EDIT.test(url.pathname));
      await isAtEditPage(page, new URL(page.url()).pathname);
    });

    test("a link to another site: the browser goes there", async ({ page }) => {
      const item = await openItem(page, where, "Site");
      const href = (await item.getAttribute("href"))!;
      expect(href.startsWith(OUTSIDE)).toBe(true);
      await item.click();
      await page.waitForURL(href);
      await expect(page.getByRole("heading", { name: "Outside" })).toBeVisible();
    });

    test("a function runs, also with a link beside it", async ({ page }) => {
      for (const [name, said] of [
        ["Note", /^note ./u],
        ["Both", /^both ./u],
      ] as const) {
        await (await openItem(page, where, name)).click();
        await expect(page.getByTestId("said")).toHaveText(said);
        expect(new URL(page.url()).pathname).toBe("/own-actions");
      }
    });

    test("a click with Ctrl or Cmd opens a tab of the browser", async ({ page, context }) => {
      const item = await openItem(page, where, "Open");
      const [tab] = await Promise.all([
        context.waitForEvent("page"),
        item.click({ modifiers: ["ControlOrMeta"] }),
      ]);
      await tab.waitForURL((url) => EDIT.test(url.pathname));
      expect(new URL(page.url()).pathname).toBe("/own-actions");
    });
  });
}

test.describe("Section 53 — a link as the only action", () => {
  for (const [how, choose] of [
    ["a click", (link: Locator) => link.click()],
    ["Enter", (link: Locator) => link.press("Enter")],
  ] as const) {
    test(`in the row: ${how} goes there within the app`, async ({ page }) => {
      const { row } = await openPage(page, "button");
      const link = row.locator("a.as-row-actions-btn");
      const href = (await link.getAttribute("href"))!;
      await choose(link);
      await isAtEditPage(page, href);
    });

    test(`in the toolbar: ${how} goes there within the app`, async ({ page }) => {
      const { table, row } = await openPage(page, "button");
      await row.getByRole("checkbox").click();
      const link = table.locator("a.as-table-actions-btn");
      const href = (await link.getAttribute("href"))!;
      await choose(link);
      await isAtEditPage(page, href);
    });
  }
});

test.describe("Section 53 — without a router, below a base path", () => {
  for (const [whose, name] of [
    ["the server's", "Open"],
    ["the page's own", "Own"],
  ] as const) {
    test(`${whose} link: a click and one with Ctrl or Cmd open the same address`, async ({
      page,
      context,
    }) => {
      const { row } = await openPage(page, "browser");
      const item = page.getByRole("menuitem", { name, exact: true });
      await row.locator(".as-row-actions-more").click();
      const href = (await item.getAttribute("href"))!;
      expect(href).toMatch(/^\/orders\/[^/]+\/edit\?from=link$/u);
      const [tab] = await Promise.all([
        context.waitForEvent("page"),
        item.click({ modifiers: ["ControlOrMeta"] }),
      ]);
      await tab.waitForURL(`**${href}`);
      await row.locator(".as-row-actions-more").click();
      await item.click();
      await page.waitForURL(`**${href}`);
      await expect(page.getByRole("heading", { name: "Edit orders #" })).toBeVisible();
      // The browser loaded the page.
      expect(await page.evaluate(() => "isSamePage" in window)).toBe(false);
    });
  }
});
