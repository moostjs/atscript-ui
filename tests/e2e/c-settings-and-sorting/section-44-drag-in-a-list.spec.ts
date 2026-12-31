// Section 44: the rows of a list in the settings are dragged where they are dropped, each time,
// with the mouse and with a finger.

import { expect, test, type Locator, type Page } from "../fixtures";
import {
  configActivePanel,
  configListLabels,
  type ConfigTab,
  gotoTable,
  MOBILE_VIEWPORT,
  newFinger,
  openConfigDialog,
} from "../helpers";

const TABS: ConfigTab[] = ["columns", "filters", "sorters"];

/** The list of a tab of the settings, by the places of its rows. */
async function openList(page: Page, tab: ConfigTab) {
  await gotoTable(page, "users");
  const dialog = await openConfigDialog(page, tab);
  const list = configActivePanel(dialog).getByRole("listbox");
  const rows = list.getByRole("option");
  const boxOf = async (part: Locator) => (await part.boundingBox())!;
  return {
    dialog,
    list,
    rows,
    labels: () => configListLabels(dialog).allTextContents(),
    grip: async (row: number) => {
      const box = await boxOf(rows.nth(row).locator(".as-orderable-list-grip"));
      return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    },
    /** On the label of a row, `share` of its height from the top. */
    inRow: async (row: number, share: number) => {
      const box = await boxOf(rows.nth(row));
      return { x: box.x + box.width * 0.4, y: box.y + box.height * share };
    },
    dragged: list.locator(".as-orderable-list-item-dragging"),
    indicator: list.locator(".as-orderable-list-drop-indicator"),
    endIndicator: list.locator(".as-orderable-list-drop-indicator-end"),
    scrollTop: () => list.evaluate((el) => el.scrollTop),
  };
}
type List = Awaited<ReturnType<typeof openList>>;

/** `labels` with the one at `from` taken out and put to `to`. */
function moved(labels: string[], from: number, to: number): string[] {
  const next = [...labels];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

test("44.1 a second drag lands where it is dropped, as the first did", async ({ page }) => {
  const { rows, grip, labels } = await openList(page, "columns");
  const first = async () => (await labels()).slice(0, 4);
  expect(await first()).toEqual(["Id", "Username", "Email", "Role"]);
  /** Drops the first row below the middle of the third. */
  async function dragDown() {
    const from = await grip(0);
    const third = (await rows.nth(2).boundingBox())!;
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(third.x + 20, third.y + third.height * 0.8, { steps: 8 });
    await page.mouse.up();
  }
  await dragDown();
  await expect.poll(first).toEqual(["Username", "Email", "Id", "Role"]);
  await dragDown();
  await expect.poll(first).toEqual(["Email", "Id", "Username", "Role"]);
});

test("44.2 the mouse: a click on the grip ticks the row, a drag with Escape changes nothing", async ({
  page,
}) => {
  const list = await openList(page, "columns");
  const before = await list.labels();
  const checked = () => list.list.locator("[aria-selected=true]").count();
  const checkedBefore = await checked();
  const from = await list.grip(1);
  const row = list.rows.nth(1);
  await page.mouse.click(from.x, from.y);
  await expect(row).toHaveAttribute("aria-selected", "false");
  await page.mouse.click(from.x, from.y);
  await expect(row).toHaveAttribute("aria-selected", "true");
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const to = await list.inRow(3, 0.8);
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await expect(list.dragged).toHaveCount(1);
  await expect(list.indicator).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(list.dragged).toHaveCount(0);
  await expect(list.indicator).toHaveCount(0);
  await page.mouse.up();
  await expect(list.dialog).toBeVisible();
  expect(await list.labels()).toEqual(before);
  expect(await checked()).toBe(checkedBefore);

  // Dropped on its own row, off the grip: no click on the row either.
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  const own = await list.inRow(1, 0.4);
  await page.mouse.move(own.x, own.y, { steps: 5 });
  await page.mouse.up();
  expect(await list.labels()).toEqual(before);
  expect(await checked()).toBe(checkedBefore);
});

test("44.3 a row moved by its buttons is the one its grip drags", async ({ page }) => {
  const list = await openList(page, "columns");
  const before = await list.labels();
  await list.rows.first().hover();
  await list.rows.first().getByTitle("Move down", { exact: true }).click();
  await expect.poll(list.labels).toEqual(moved(before, 0, 1));
  const from = await list.grip(1);
  const to = await list.inRow(3, 0.8);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 8 });
  await page.mouse.up();
  await expect.poll(list.labels).toEqual(moved(before, 0, 3));
});

test.describe("a finger", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: MOBILE_VIEWPORT });
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through CDP");

  for (const tab of TABS) {
    test(`44.4 ${tab}: drags a row down and up by its grip`, async ({ page }) => {
      const list = await openList(page, tab);
      const finger = await newFinger(page);
      const before = await list.labels();
      await finger.down(await list.grip(0));
      await finger.moveTo(await list.inRow(2, 0.8));
      await expect(list.dragged).toHaveCount(1);
      await expect(list.indicator).toHaveCount(1);
      await finger.up();
      await expect.poll(list.labels).toEqual(moved(before, 0, 2));
      await finger.down(await list.grip(3));
      await finger.moveTo(await list.inRow(1, 0.2));
      await finger.up();
      await expect.poll(list.labels).toEqual(moved(moved(before, 0, 2), 3, 1));
      await expect(list.dragged).toHaveCount(0);
      await expect(list.indicator).toHaveCount(0);
      expect(await list.scrollTop()).toBe(0);
    });
  }

  test("44.5 the list scrolls while a row is dragged near its edge", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    const list = await openList(page, "columns");
    const finger = await newFinger(page);
    const before = await list.labels();
    const area = (await list.list.boundingBox())!;
    const end = await list.list.evaluate((el) => el.scrollHeight - el.clientHeight);
    expect(end).toBeGreaterThan(60);

    const from = await list.grip(0);
    await finger.down(from);
    await finger.moveTo({ x: from.x, y: area.y + area.height - 6 });
    await expect.poll(list.scrollTop).toBeGreaterThanOrEqual(end - 1);
    // It goes below the last row: a line shows it there, in view.
    await expect(list.indicator).toHaveCount(0);
    const line = (await list.endIndicator.boundingBox())!;
    expect(line.y + line.height).toBeLessThanOrEqual(area.y + area.height + 0.5);
    expect(line.y).toBeGreaterThan(area.y + area.height - 6);
    await finger.up();
    await expect(list.endIndicator).toHaveCount(0);
    await expect.poll(async () => (await list.labels()).at(-1)).toBe(before[0]);

    const back = await list.grip(before.length - 1);
    await finger.down(back);
    await finger.moveTo({ x: back.x, y: area.y + 6 });
    await expect.poll(list.scrollTop).toBe(0);
    await finger.up();
    await expect.poll(list.labels).toEqual(before);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("44.6 on the rest of the row a finger scrolls, and a tap selects", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 520 });
    const list = await openList(page, "columns");
    const finger = await newFinger(page);
    const before = await list.labels();
    await finger.down(await list.inRow(2, 0.5));
    const to = await list.inRow(0, 0.2);
    await finger.moveTo(to);
    await finger.up();
    await expect.poll(list.scrollTop).toBeGreaterThan(20);
    await expect(list.dragged).toHaveCount(0);
    expect(await list.labels()).toEqual(before);

    const last = list.rows.last();
    await last.scrollIntoViewIfNeeded();
    const was = await last.getAttribute("aria-selected");
    await last.tap();
    await expect(last).toHaveAttribute("aria-selected", was === "true" ? "false" : "true");
  });

  /** What ends a drag without a drop; `true`: the finger is still on the screen then. */
  const CANCELS: Record<
    string,
    (page: Page, list: List, finger: Awaited<ReturnType<typeof newFinger>>) => Promise<boolean>
  > = {
    Escape: async (page) => {
      await page.keyboard.press("Escape");
      return true;
    },
    "a call or a gesture of the system": async (_page, _list, finger) => {
      await finger.cancel();
      return false;
    },
    "a second finger": async (_page, list, finger) => {
      await finger.second(await list.inRow(0, 0.5));
      return true;
    },
    "a drop outside of the list": async (page, _list, finger) => {
      await finger.moveTo({ x: 195, y: 20 });
      await finger.up();
      return false;
    },
  };
  for (const [how, cancel] of Object.entries(CANCELS)) {
    test(`44.7 ${how} ends the drag without a change`, async ({ page }) => {
      const list = await openList(page, "columns");
      const finger = await newFinger(page);
      const before = await list.labels();
      await finger.down(await list.grip(3));
      await finger.moveTo(await list.inRow(1, 0.2));
      await expect(list.dragged).toHaveCount(1);
      const isDown = await cancel(page, list, finger);
      await expect(list.dragged).toHaveCount(0);
      await expect(list.indicator).toHaveCount(0);
      if (isDown) await finger.up();
      await expect(list.dialog).toBeVisible();
      expect(await list.labels()).toEqual(before);

      // Nothing is left over: the next drag works.
      await finger.down(await list.grip(0));
      await finger.moveTo(await list.inRow(2, 0.8));
      await finger.up();
      await expect.poll(list.labels).toEqual(moved(before, 0, 2));
    });
  }

  test("44.8 the dialog closed during a drag leaves nothing behind", async ({ page }) => {
    let list = await openList(page, "columns");
    const before = await list.labels();
    const finger = await newFinger(page);
    await finger.down(await list.grip(0));
    await finger.moveTo(await list.inRow(2, 0.8));
    await list.dialog.locator(".as-dialog-close, .as-config-dialog-close").evaluate((el) => {
      (el as HTMLElement).click();
    });
    await expect(list.dialog).toHaveCount(0);
    await finger.up();
    list = await openList(page, "columns");
    expect(await list.labels()).toEqual(before);
  });

  for (const tab of TABS) {
    test(`44.9 ${tab}: a row shows two buttons to move it, and its label`, async ({ page }) => {
      const list = await openList(page, tab);
      const before = await list.labels();
      const row = list.rows.nth(1);
      const buttons = row.locator(".as-orderable-list-item-actions button:visible");
      await expect(buttons).toHaveCount(2);
      await expect(buttons.first()).toHaveAttribute("title", "Move up");
      await expect(buttons.last()).toHaveAttribute("title", "Move down");
      await buttons.first().tap();
      await expect.poll(list.labels).toEqual(moved(before, 1, 0));
      await list.rows.nth(1).getByTitle("Move down", { exact: true }).tap();
      await expect.poll(list.labels).toEqual(moved(moved(before, 1, 0), 1, 2));
      for (const label of await configListLabels(list.dialog).all()) {
        const [shown, all] = await label.evaluate((el) => [el.clientWidth, el.scrollWidth]);
        expect(shown, (await label.textContent())!).toBeGreaterThanOrEqual(all!);
      }
    });
  }
});
