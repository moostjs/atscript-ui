// Section 65: the quick view of a record (`quickView`), on the pages of the orders and the products.

import { type Locator, type Page, expect, test } from "../fixtures";
import { authFileFor, columnCellIndex, gotoTable, textContrast } from "../helpers";

const rowsOf = (page: Page) => page.locator("table[data-as-main-table] tbody tr[id]");
const viewOf = (page: Page) => page.locator("dialog.as-quick-view");
const box = async (of: Locator) => (await of.boundingBox())!;

/** The cells of a column, once the names of its codes are there. */
async function cellsOf(page: Page, path: string): Promise<Locator[]> {
  const index = await columnCellIndex(page.locator("table[data-as-main-table]"), path);
  await expect(rowsOf(page).first().locator("td").nth(index)).toContainText("(");
  return (await rowsOf(page).all()).map((row) => row.locator("td").nth(index));
}

/** Reads of one record, in order. */
function recordReads(page: Page): string[] {
  const reads: string[] = [];
  page.on("request", (request) => {
    const url = decodeURIComponent(request.url());
    if (/\/query\?.*\$limit=2(&|$)/.test(url)) reads.push(url);
  });
  return reads;
}

for (const path of ["orders", "orders-window"]) {
  test(`65 /${path}: a press on a name opens the facts, the row stays as it is`, async ({
    page,
  }) => {
    await gotoTable(page, path, { apiPath: "orders" });
    const [first, second] = await cellsOf(page, "customerId");
    const name = first!.getByRole("button");
    const text = (await name.textContent())!.replace(/ \(\d+\)$/, "");
    // As wide as the name, not as the cell.
    expect((await box(name)).width).toBeLessThan((await box(first!)).width - 20);

    await name.click();
    const view = page.getByRole("dialog", { name: text });
    await expect(view).toBeFocused();
    await expect(name).toHaveAttribute("aria-expanded", "true");
    await expect(view.locator("dt")).toHaveText(["City", "Created"]);
    await expect(view.locator(".as-quick-view-description")).toContainText("@");
    await expect(view.locator("dd").nth(1)).toContainText(/\d{4}/);
    const [below, above] = [await box(view), await box(name)];
    expect(below.y).toBeGreaterThan(above.y + above.height);
    expect(below.y - above.y - above.height).toBeLessThan(12);
    await expect(rowsOf(page).first()).not.toHaveAttribute("aria-selected", "true");

    // Another name changes it with one press; a double click does not close it again.
    await second!.getByRole("button").dblclick();
    await expect(viewOf(page)).toHaveCount(1);
    await expect(viewOf(page)).not.toHaveAccessibleName(text);
    await expect(second!.getByRole("button")).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Escape");
    await expect(viewOf(page)).toHaveCount(0);
    await expect(second!.getByRole("button")).toBeFocused();
    await expect(page).toHaveURL(new RegExp(`/${path}`, "u"));
  });
}

test("65 keyboard: Enter opens, Tab goes through and on from the name", async ({
  page,
  browserName,
}) => {
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  // Safari's Tab leaves out buttons and links; with Alt it goes to all.
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  const name = first!.getByRole("button");
  await name.focus();
  await page.keyboard.press("Enter");
  const view = viewOf(page);
  await expect(view).toBeFocused();
  await page.keyboard.press(tab);
  await expect(view.getByRole("button", { name: "Close" })).toBeFocused();
  await page.keyboard.press(tab);
  await expect(view.getByRole("link", { name: "Open customer" })).toBeFocused();
  await page.keyboard.press(tab);
  await expect(view).toHaveCount(0);
  const next = await page.evaluate(() => document.activeElement!.className);
  expect(next).toContain("as-cell-ref-btn");
  await expect(name).not.toBeFocused();
});

test("65 a press outside closes it and does what it does", async ({ page }) => {
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  await first!.getByRole("button").click();
  await expect(viewOf(page)).toBeVisible();
  const filter = page.getByRole("combobox", { name: "Status" });
  await filter.click();
  await expect(viewOf(page)).toHaveCount(0);
  await expect(filter).toBeFocused();
});

test("65 the link goes through the router, and Ctrl-click belongs to the browser", async ({
  page,
}) => {
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  await first!.getByRole("button").click();
  const link = viewOf(page).getByRole("link", { name: "Open customer" });
  await expect(link).toHaveAttribute("href", /\/customers\/\d+\/edit$/);
  await page.evaluate(() => Object.assign(window, { isSamePage: true }));
  const tab = page.context().waitForEvent("page");
  await link.click({ modifiers: ["ControlOrMeta"] });
  await (await tab).close();
  await expect(page).toHaveURL(/\/orders/);
  await expect(link).toBeVisible();
  await link.click();
  await page.waitForURL(/\/customers\/\d+\/edit$/);
  expect(await page.evaluate(() => "isSamePage" in window)).toBe(true);
});

test("65 one request for a record, none for one read a moment ago", async ({ page }) => {
  const reads = recordReads(page);
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  expect(reads).toEqual([]);
  const name = first!.getByRole("button");
  for (let i = 0; i < 2; i++) {
    await name.click();
    await expect(viewOf(page).locator("dd").first()).not.toBeEmpty();
    await name.click();
    await expect(viewOf(page)).toHaveCount(0);
  }
  expect(reads).toHaveLength(1);
});

test("65 a name that is cut off shows itself whole, but not beside its quick view", async ({
  page,
  browser,
}) => {
  const narrow = ".as-cell-ref-btn { max-width: 4em !important }";
  await gotoTable(page, "orders");
  await page.addStyleTag({ content: narrow });
  const [first, second] = await cellsOf(page, "customerId");
  const bubble = page.locator(".as-name-bubble");
  const name = first!.getByRole("button");
  await name.hover();
  await expect(bubble).toHaveText((await name.textContent())!);
  await name.click();
  await expect(viewOf(page)).toBeVisible();
  await expect(bubble).toHaveCount(0);
  // Away and back, while it is open.
  await page.mouse.move(2, 2);
  await name.hover();
  await page.waitForTimeout(500);
  await expect(bubble).toHaveCount(0);
  await page.keyboard.press("Escape");
  await second!.getByRole("button").hover();
  await expect(bubble).toHaveText((await second!.textContent())!.trim());

  const context = await browser.newContext({
    viewport: { width: 390, height: 700 },
    hasTouch: true,
    storageState: authFileFor("admin"),
  });
  const phone = await context.newPage();
  await gotoTable(phone, "orders");
  await phone.addStyleTag({ content: narrow });
  const [cell] = await cellsOf(phone, "customerId");
  const button = cell!.getByRole("button");
  await button.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await box(button);
  const at = { clientX: x + width / 2, clientY: y + height / 2 };
  const touch = { ...at, pointerType: "touch", pointerId: 7, isPrimary: true, bubbles: true };
  const text = button.locator(".as-cell-ref-text");
  await text.dispatchEvent("pointerdown", touch);
  await expect(phone.locator(".as-name-bubble")).toHaveText((await button.textContent())!);
  // The browser clicks right after the finger is lifted.
  await text.evaluate((el, init) => {
    el.dispatchEvent(new PointerEvent("pointerup", init));
    el.dispatchEvent(new MouseEvent("click", { ...init, detail: 1, cancelable: true }));
  }, touch);
  await expect(phone.locator(".as-name-bubble")).toHaveCount(0);
  await expect(viewOf(phone)).toHaveCount(0);
  await context.close();
});

test("65 a slow answer shows bars, a failure asks to try again", async ({ page }) => {
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  let go: (() => void) | undefined;
  let isBroken = true;
  await page.route(/\/customers\/query\?.*limit=2(&|$)/, async (route) => {
    await new Promise<void>((resolve) => (go = resolve));
    // Without any answer it is "Not available offline": section 70.
    await (isBroken ? route.fulfill({ status: 429, json: {} }) : route.continue());
  });
  await first!.getByRole("button").click();
  const view = viewOf(page);
  await expect(view.locator(".as-facts-bar")).toHaveCount(3);
  await expect(view.locator("dt")).toHaveText(["City", "Created"]);
  const { height } = await box(view);
  go!();
  await expect(view.getByText("This could not be loaded.")).toBeVisible();
  await expect(view.getByRole("link")).toHaveCount(0);
  isBroken = false;
  await view.getByRole("button", { name: "Try again" }).click();
  await expect(view.locator(".as-facts-bar")).toHaveCount(3);
  go!();
  await expect(view.locator("dd").nth(1)).toContainText(/\d{4}/);
  // Nothing jumps.
  expect(Math.abs((await box(view)).height - height)).toBeLessThan(2);
});

test("65 it moves along with the name, and closes when the name is gone", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  await first!.getByRole("button").click();
  await expect(viewOf(page)).toBeVisible();
  const scroll = page.locator(".as-table-scroll-container").first();
  const before = await box(viewOf(page));
  await scroll.evaluate((el) => el.scrollBy(0, 10));
  await expect.poll(async () => (await box(viewOf(page))).y).toBeLessThan(before.y);
  await scroll.evaluate((el) => el.scrollBy(0, 200));
  await expect(viewOf(page)).toHaveCount(0);
});

test("65 /products: a name that is a link, and one that opens by the mouse", async ({ page }) => {
  await gotoTable(page, "products");
  const [category] = await cellsOf(page, "categoryId");
  await expect(category!.getByRole("link")).toHaveAttribute("href", /\/categories\/\d+\/edit$/);
  await category!.getByRole("button", { name: /^Quick view of/ }).click();
  await expect(viewOf(page).locator("dt").first()).toHaveText("Slug");
  await page.keyboard.press("Escape");

  const [creator] = await cellsOf(page, "createdById");
  await creator!.getByRole("button").hover();
  const view = viewOf(page);
  await expect(view).toBeVisible();
  await expect(view).not.toBeFocused();
  await expect(view.locator("dt")).toHaveText(["Email", "Status"]);
  await view.hover();
  await page.waitForTimeout(400);
  await expect(view).toBeVisible();
  await page.mouse.move(2, 2);
  await expect(view).toHaveCount(0);
});

test("65 on a phone it comes from below, and a tap beside it only closes it", async ({
  browser,
}) => {
  const context = await browser.newContext({
    viewport: { width: 390, height: 700 },
    hasTouch: true,
    storageState: authFileFor("admin"),
  });
  const page = await context.newPage();
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  await first!.getByRole("button").tap();
  const view = viewOf(page);
  await expect(view).toBeFocused();
  await expect(view.locator("dd").nth(1)).toContainText(/\d{4}/);
  await expect.poll(async () => Math.round((await box(view)).x)).toBe(0);
  const place = await box(view);
  expect(place.width).toBeGreaterThan(385);
  await expect
    .poll(async () => {
      const { y, height } = await box(view);
      return Math.round(y + height);
    })
    .toBeGreaterThanOrEqual(699);
  await page.touchscreen.tap(200, 200);
  await expect(view).toHaveCount(0);
  await expect(page).toHaveURL(/\/orders/);
  await expect(rowsOf(page).first()).not.toHaveAttribute("aria-selected", "true");
  await context.close();
});

test("65 a user sees only the facts that are for them", async ({ browser }) => {
  const context = await browser.newContext({ storageState: authFileFor("viewer") });
  const page = await context.newPage();
  await gotoTable(page, "orders");
  const [assignee] = await cellsOf(page, "assigneeId");
  await assignee!.getByRole("button").click();
  await expect(viewOf(page).locator("dt")).toHaveText(["Status"]);
  await context.close();
});

test("65 the look: a dotted line, contrast, no overflow, in light and dark", async ({ page }) => {
  await gotoTable(page, "orders");
  const [first] = await cellsOf(page, "customerId");
  const text = first!.locator(".as-cell-ref-text");
  const line = await text.evaluate((el) => {
    const { borderBottomStyle, borderBottomWidth, color } = getComputedStyle(el);
    return [
      borderBottomStyle,
      borderBottomWidth,
      color === getComputedStyle(el.closest("td")!).color,
    ];
  });
  expect(line).toEqual(["dotted", "1px", true]);
  await first!.getByRole("button").click();
  const view = viewOf(page);
  await expect(view.locator("dd").nth(1)).toContainText(/\d{4}/);
  for (const theme of ["light", "dark"]) {
    await page.evaluate((name) => {
      document.documentElement.classList.toggle("dark", name === "dark");
    }, theme);
    await page.waitForTimeout(300);
    for (const part of ["h2", ".as-quick-view-description", "dt", "dd", "a"]) {
      expect(
        await textContrast(view.locator(part).first()),
        `${theme} ${part}`,
      ).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(await view.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  const icon = view.locator(".i-as-close");
  expect(await icon.evaluate((el) => getComputedStyle(el).maskImage)).toContain("url(");
});
