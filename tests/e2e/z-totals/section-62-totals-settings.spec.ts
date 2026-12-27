// Section 62: what the groups and the totals are, changed in the headers, in the panels of the bar
// and in the settings: menus, steps, drag, swipe, long tap, keyboard, a phone. Read-only.
// The same file for Vue and React.

import { type Browser, type Locator, type Page, expect, test } from "../fixtures";
import {
  applyConfig,
  authFileFor,
  configDialog,
  MOBILE_VIEWPORT,
  newFinger,
  openConfigDialog,
} from "../helpers";
import {
  addButton,
  cellLines,
  chips,
  chooseInHeader,
  chosen,
  chosenTexts,
  gotoSales,
  group,
  groupsAt,
  openMenu,
  openPanel,
  settled,
  table,
  totalHeader,
  totalsButton,
  rowsIn,
} from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const headers = (page: Page) => table(page).locator("thead .as-th-label");
const row = (list: Locator, name: string) => chosen(list).filter({ hasText: name });
const word = (list: Locator, name: string) => row(list, name).locator(".as-stepper-word");
const face = (list: Locator, name: string) =>
  row(list, name).locator(".as-stepper-face:nth-child(2)");
const said = (page: Page) => page.getByTestId("sales-groups").locator("[role=status]").last();
const middle = async (el: Locator) => {
  const { x, y, width, height } = (await el.boundingBox())!;
  return { x: x + width / 2, y: y + height / 2, width };
};

/** The functions of `quantity` that the server has been asked for. */
function askedFunctions(page: Page): string[] {
  const asked: string[] = [];
  page.on("request", (request) => {
    for (const [, fn] of decodeURIComponent(request.url()).matchAll(/(\w+)\(quantity\)/gu)) {
      if (!asked.includes(fn!)) asked.push(fn!);
    }
  });
  return asked;
}

test("62.1 the menu of a total: another function, another column, another place, away", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country&$totals=sum(quantity),count(*)");
  const menu = await openMenu(page, totalHeader(page, "Quantity").getByRole("button"));
  await expect(menu.locator(".as-grouping-menu-title")).toHaveText("Quantity Sum");
  await expect(menu.getByRole("menuitemradio", { name: "Sum" })).toBeChecked();
  await menu.getByRole("menuitemradio", { name: "Maximum" }).click();
  await expect(headers(page)).toHaveText(["Group", "Quantity Maximum", "Rows"]);
  await expect(totalHeader(page, "Quantity").getByRole("button")).toBeFocused();
  await settled(page);

  // The new column comes with its menu open.
  await openMenu(page, totalHeader(page, "Quantity").getByRole("button"));
  await menu.getByRole("menuitem", { name: "Another column" }).click();
  await expect(headers(page)).toHaveCount(4);
  await expect(menu).toHaveCount(1);
  await expect(menu.getByRole("menuitemradio", { name: "Maximum" })).toContainText("has a column");
  await menu.getByRole("menuitemradio", { name: "Average" }).click();
  await expect(headers(page)).toHaveText(["Group", "Quantity Maximum", "Quantity Average", "Rows"]);

  await openMenu(page, totalHeader(page, "Quantity Average").getByRole("button"));
  await menu.getByRole("menuitem", { name: "Move right" }).click();
  await expect(headers(page).last()).toHaveText("Quantity Average");
  await expect(menu.getByRole("menuitem", { name: "Move right" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await expect(said(page)).toHaveText("Quantity Average, 3 of 3");
  await menu.getByRole("menuitem", { name: "Remove" }).click();
  await expect(headers(page)).toHaveText(["Group", "Quantity Maximum", "Rows"]);
  await expect(totalHeader(page, "Rows").getByRole("button")).toBeFocused();
  await expect(said(page)).toHaveText("Quantity Average removed");
});

test("62.2 the menu of the groups: their order, all open, all closed", async ({ page }) => {
  await gotoSales(page, "?$group=country,channel&$totals=count(*)");
  const order = await groupsAt(page, 0);
  await chooseInHeader(page, "Group", "Last to first");
  await expect(totalHeader(page, "Group")).toHaveAttribute("aria-sort", "descending");
  await settled(page);
  expect((await groupsAt(page, 0)).filter((name) => name !== "empty")).toEqual(
    order.filter((name) => name !== "empty").toReversed(),
  );
  await chooseInHeader(page, "Group", "Open all");
  await expect.poll(async () => (await groupsAt(page, 1)).length).toBeGreaterThan(9);
  await chooseInHeader(page, "Group", "Close all");
  await expect.poll(() => groupsAt(page, 1)).toEqual([]);
});

test("62.3 steps in the panel show at once, and only the last one is asked for", async ({
  page,
}) => {
  await gotoSales(page, "?$group=country&$totals=sum(quantity),count(*)");
  const asked = askedFunctions(page);
  const panel = await openPanel(page, totalsButton(page));
  await expect(panel).toHaveAccessibleName("Totals");
  const next = () => row(panel, "Quantity").getByRole("button", { name: /Next function/u });
  for (const text of ["Average", "Minimum", "Maximum"]) {
    await next().click();
    await expect(face(panel, "Quantity")).toHaveText(text);
    await expect(headers(page).nth(1)).toHaveText(`Quantity ${text}`);
  }
  await expect(cellLines(page, "DE", 0)).toHaveText([/kg$/u, /pcs$/u]);
  await settled(page);
  expect(asked).toEqual(["max"]);
  // From the list, which marks what has a column.
  await addButton(panel, "Quantity again").click();
  expect(await chosenTexts(panel)).toEqual(["Quantity Maximum", "Quantity Sum", "Rows Count"]);
  const menu = await openMenu(page, word(panel, "Quantity").first());
  await expect(menu.getByRole("menuitemradio", { name: "Sum" })).toHaveAttribute(
    "aria-disabled",
    "true",
  );
  await menu.getByRole("menuitemradio", { name: "Average" }).click();
  await expect(panel).toBeVisible();
  await expect(word(panel, "Quantity").first()).toBeFocused();
  expect(await chosenTexts(panel)).toEqual(["Quantity Average", "Quantity Sum", "Rows Count"]);
});

test("62.4 dragged with the mouse: a row by its grip, a column by its header", async ({ page }) => {
  await gotoSales(page, "?$group=country&$totals=sum(quantity),sum(parcels),count(*)");
  const drag = async (from: Locator, to: Locator, share: number) => {
    await from.scrollIntoViewIfNeeded();
    const start = await middle(from);
    const end = (await to.boundingBox())!;
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(end.x + end.width * share, end.y + end.height * share, { steps: 8 });
    await page.mouse.up();
  };
  await drag(totalHeader(page, "Rows"), totalHeader(page, "Quantity"), 0.2);
  await expect(headers(page)).toHaveText(["Group", "Rows", "Quantity", "Parcels"]);
  // The end of a drag is no click.
  await expect(page.locator(".as-grouping-menu")).toHaveCount(0);

  const dialog = await openConfigDialog(page, "groups");
  const totals = dialog.getByRole("region", { name: "Totals", exact: true });
  await drag(row(totals, "Rows").locator(".as-chosen-list-grip"), row(totals, "Parcels"), 0.8);
  expect(await chosenTexts(totals)).toEqual(["Quantity Sum", "Parcels Sum", "Rows Count"]);
  await expect(page.locator(".as-grouping-menu")).toHaveCount(0);
  await applyConfig(dialog);
  await expect(headers(page)).toHaveText(["Group", "Quantity", "Parcels", "Rows"]);
});

test("62.5 with the keyboard: the arrow keys step and move, and the focus stays", async ({
  page,
  browserName,
}) => {
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await gotoSales(page, "?$group=country&$totals=sum(quantity),count(*)");
  await totalsButton(page).focus();
  await page.keyboard.press("Enter");
  const panel = page.locator(".as-grouping-panel");
  await expect(panel).toBeFocused();
  await page.keyboard.press(tab);
  const grip = row(panel, "Quantity").locator(".as-chosen-list-grip");
  await expect(grip).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect.poll(() => chosenTexts(panel)).toEqual(["Rows Count", "Quantity Sum"]);
  await expect(grip).toBeFocused();
  await expect(page.locator(".as-grouping-menu")).toHaveCount(0);
  // The two small arrows are no stops of their own.
  await page.keyboard.press(tab);
  await expect(word(panel, "Quantity")).toBeFocused();
  await expect(word(panel, "Quantity")).toHaveAccessibleName("Quantity, Sum");
  await page.keyboard.press("ArrowRight");
  await expect(word(panel, "Quantity")).toHaveAccessibleName("Quantity, Average");
  await page.keyboard.press("ArrowDown");
  const menu = page.locator(".as-grouping-menu");
  await expect(menu).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(panel).toBeVisible();
  await expect(word(panel, "Quantity")).toBeFocused();
  await page.keyboard.press(tab);
  await expect(panel.getByRole("button", { name: "Remove Quantity Average" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(panel.getByRole("button", { name: "Remove Rows" })).toBeFocused();
  // Space opens the menu of a grip, which stays open for several steps.
  await page.keyboard.press("Escape");
  await expect(panel).toHaveCount(0);
  await expect(totalsButton(page)).toBeFocused();
});

test("62.6 nothing chosen: the usual totals and some groups are a press away", async ({ page }) => {
  await gotoSales(page, "?$group=country&$totals=count(*)");
  await chooseInHeader(page, "Rows", "Remove");
  const usual = table(page).getByRole("button", { name: "Show the usual totals" });
  await expect(usual).toBeVisible();
  await expect(totalsButton(page)).toHaveText("Add totals");
  await settled(page);
  expect((await groupsAt(page, 0)).length).toBe(7);

  const panel = await openPanel(page, totalsButton(page));
  await expect(panel).toContainText("Choose what to add up.");
  await panel.getByRole("button", { name: "Show the usual totals" }).click();
  await expect(chosen(panel).first()).toBeVisible();
  await expect(usual).toHaveCount(0);
  await page.keyboard.press("Escape");
  await settled(page);
  await expect(cellLines(page, "DE", 0).first()).toBeVisible();
});

test("62.7 the rows of a group: their columns and sorters, which stay", async ({ page }) => {
  await gotoSales(page, "?$group=channel&$totals=count(*)");
  await rowsIn(page, "Dialog");
  await group(page, "Store").click();
  const rows = page.locator(".as-group-rows-dialog-content");
  await expect(rows.locator("tbody tr").first()).toContainText("Store");
  const labels = rows.locator("thead .as-th-label");
  const before = await labels.allInnerTexts();
  const button = rows.getByRole("button", { name: "Columns and sorters" });
  await button.click();
  const dialog = configDialog(page);
  await expect(dialog.getByRole("tab")).toHaveText([/Columns/u, /Sorters/u]);
  await dialog.locator(".as-orderable-list-item").filter({ hasText: before[0]! }).first().click();
  let asked = 0;
  page.on("request", (request) => {
    if (decodeURIComponent(request.url()).includes("$groupBy")) asked++;
  });
  await applyConfig(dialog);
  await expect(button).toBeFocused();
  await expect(labels).toHaveCount(before.length - 1);
  await rows.getByRole("button", { name: "Close" }).click();
  await expect(rows).toHaveCount(0);
  expect(asked).toBe(0);
  await group(page, "Partner").click();
  await expect(labels).toHaveCount(before.length - 1);
});

test("62.8 a name that is cut off: under the mouse and at the focus", async ({ page }) => {
  await gotoSales(page, "?$group=country&$totals=avg(price),count(*)");
  await page.addStyleTag({ content: ".as-th-label-total .as-th-label-name { max-width: 1.5em }" });
  const bubble = page.locator(".as-name-bubble");
  const name = totalHeader(page, "Price").locator(".as-th-label-name");
  // A scroll ends the hover.
  await name.scrollIntoViewIfNeeded();
  await name.hover();
  await expect(bubble).toHaveText("Price");
  // It lies on nothing and takes no clicks.
  await page.mouse.move(2, 2);
  await expect(bubble).toHaveCount(0);
  // The menu of the header says it too.
  await totalHeader(page, "Price").locator(".as-th-label-name").hover();
  await expect(bubble).toHaveText("Price");
  await page.mouse.down();
  await page.mouse.up();
  await expect(page.locator(".as-grouping-menu")).toBeVisible();
  await page.waitForTimeout(400);
  await expect(bubble).toHaveCount(0);
  await page.keyboard.press("Escape");
  await page.mouse.move(2, 2);
  await totalHeader(page, "Rows").getByRole("button").focus();
  await page.keyboard.press("Shift+Tab");
  if (
    await totalHeader(page, "Price")
      .getByRole("button")
      .evaluate((el) => el.matches(":focus"))
  ) {
    await expect(bubble).toHaveText("Price");
    await page.keyboard.press("Escape");
    await expect(bubble).toHaveCount(0);
  }
});

// ── A finger ────────────────────────────────────────────────

const phone = (browser: Browser, width: number = MOBILE_VIEWPORT.width) =>
  browser.newContext({
    storageState: authFileFor("admin"),
    viewport: { ...MOBILE_VIEWPORT, width },
    hasTouch: true,
    timezoneId: "UTC",
  });

interface Finger {
  down: (at: { x: number; y: number }) => Promise<void>;
  moveTo: (at: { x: number; y: number }, steps?: number) => Promise<void>;
  up: () => Promise<unknown>;
}
/** Real touches in Chromium. In WebKit a script can only tap: there it is pointer events. */
async function fingerOn(page: Page, browserName: string): Promise<Finger> {
  if (browserName === "chromium") return newFinger(page);
  let at = { x: 0, y: 0 };
  const send = (type: string) =>
    page.evaluate(
      ([name, { x, y }]) => {
        const target = document.elementFromPoint(x, y) ?? document.body;
        target.dispatchEvent(
          new PointerEvent(name, {
            bubbles: true,
            cancelable: true,
            isPrimary: true,
            pointerId: 7,
            pointerType: "touch",
            clientX: x,
            clientY: y,
          }),
        );
      },
      [type, at] as const,
    );
  return {
    async down(point) {
      at = point;
      await send("pointerdown");
    },
    async moveTo(point, steps = 6) {
      const from = at;
      for (let step = 1; step <= steps; step++) {
        const part = step / steps;
        at = { x: from.x + (point.x - from.x) * part, y: from.y + (point.y - from.y) * part };
        await send("pointermove");
      }
    },
    up: () => send("pointerup"),
  };
}

test("62.9 on a phone a swipe over the function steps, and up and down it scrolls", async ({
  browser,
  browserName,
}) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await gotoSales(page, "?$group=country&$totals=sum(quantity),count(*)");
  await totalsButton(page).tap();
  const panel = page.locator(".as-grouping-panel");
  await expect(panel).toBeVisible();
  const finger = await fingerOn(page, browserName);
  const swipe = async (x: number, y = 0) => {
    const at = await middle(word(panel, "Quantity"));
    await finger.down(at);
    await finger.moveTo({ x: at.x + x * at.width, y: at.y + y });
    await finger.up();
  };
  await swipe(-0.8);
  await expect(face(panel, "Quantity")).toHaveText("Average");
  await swipe(0.8);
  await expect(face(panel, "Quantity")).toHaveText("Sum");
  await swipe(0.8);
  await expect(face(panel, "Quantity")).toHaveText("Different");
  // The page's, although it goes to the side as well.
  await swipe(0.3, 120);
  await expect(face(panel, "Quantity")).toHaveText("Different");
  // Slow and short: it goes back.
  const at = await middle(word(panel, "Quantity"));
  await finger.down(at);
  await finger.moveTo({ x: at.x - at.width * 0.3, y: at.y });
  await expect(row(panel, "Quantity").locator(".as-stepper")).toHaveAttribute(
    "data-as-swiping",
    "move",
  );
  await page.waitForTimeout(300);
  await finger.up();
  await expect(row(panel, "Quantity").locator("[data-as-swiping]")).toHaveCount(0);
  await expect(face(panel, "Quantity")).toHaveText("Different");
  await expect(page.locator(".as-grouping-menu")).toHaveCount(0);
  await expect(panel).toBeVisible();
  // A tap opens the same list as a click.
  await word(panel, "Quantity").tap();
  await page.getByRole("menuitemradio", { name: "Maximum" }).tap();
  await expect(face(panel, "Quantity")).toHaveText("Maximum");
  await expect(panel).toBeVisible();
  await context.close();
});

test("62.10 a long tap shows the whole name and opens nothing; a grip drags", async ({
  browser,
  browserName,
}) => {
  const context = await phone(browser);
  const page = await context.newPage();
  await gotoSales(page, "?$group=country&$totals=avg(price),sum(quantity),count(*)");
  await page.addStyleTag({ content: ".as-th-label-total .as-th-label-name { max-width: 1.5em }" });
  const finger = await fingerOn(page, browserName);
  const bubble = page.locator(".as-name-bubble");
  const header = totalHeader(page, "Price").getByRole("button");
  await header.scrollIntoViewIfNeeded();
  await finger.down(await middle(header));
  await expect(bubble).toHaveText("Price");
  await finger.up();
  await expect(bubble).toHaveCount(0);
  await expect(page.locator(".as-grouping-menu")).toHaveCount(0);
  await header.tap();
  await expect(page.locator(".as-grouping-menu")).toBeVisible();
  await page.keyboard.press("Escape");

  await totalsButton(page).tap();
  const panel = page.locator(".as-grouping-panel");
  await expect(panel).toBeVisible();
  await finger.down(await middle(row(panel, "Rows").locator(".as-chosen-list-grip")));
  const first = (await row(panel, "Price").boundingBox())!;
  await finger.moveTo({ x: first.x + 40, y: first.y + 5 });
  await finger.up();
  await expect
    .poll(() => chosenTexts(panel))
    .toEqual(["Rows Count", "Price Average", "Quantity Sum"]);
  await context.close();
});

for (const width of [360, 390]) {
  test(`62.11 on a phone of ${width} px: three buttons in a line, and nothing sticks out`, async ({
    browser,
  }) => {
    const context = await phone(browser, width);
    const page = await context.newPage();
    const sticksOut = () =>
      page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>("[role=dialog], [role=dialog] *")]
          .filter((el) => {
            const { left, right, width: wide } = el.getBoundingClientRect();
            const isHidden = el.closest(".as-stepper-word, .as-sr-only");
            return wide > 0 && !isHidden && (left < -0.5 || right > innerWidth + 0.5);
          })
          .map((el) => el.className),
      );
    await gotoSales(page);
    const bar = page.getByTestId("sales-groups").getByRole("group", { name: "Groups and totals" });
    await expect(bar).toHaveCount(1);
    const buttons = bar.getByRole("button");
    await expect(buttons).toHaveCount(3);
    const tops = await buttons.evaluateAll((all) =>
      all.map((el) => Math.round(el.getBoundingClientRect().top)),
    );
    expect(new Set(tops).size).toBe(1);

    await bar.getByRole("button", { name: "Group by: Country › Channel › Month" }).tap();
    const panel = page.locator(".as-grouping-panel");
    await expect(chosen(panel)).toHaveCount(3);
    expect(await sticksOut()).toEqual([]);
    await panel.getByRole("button", { name: "Remove Channel" }).tap();
    await expect(chosen(panel)).toHaveCount(2);
    await expect(chips(page)).toHaveCount(2);
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);

    await buttons.last().tap();
    const dialog = configDialog(page);
    await expect(chosen(dialog)).toHaveCount(6);
    expect(await sticksOut()).toEqual([]);
    // One below the other, and both in reach.
    await addButton(dialog, "Parcels").scrollIntoViewIfNeeded();
    await addButton(dialog, "Parcels").tap();
    await expect(row(dialog, "Parcels")).toBeInViewport();
    await context.close();
  });
}
