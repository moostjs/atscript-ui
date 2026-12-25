// Section 56: the scrollbar of a window table is dragged with the mouse and with a finger.

import { expect, test, type Page } from "../fixtures";
import { gotoTable, MOBILE_VIEWPORT, newFinger } from "../helpers";

async function openWindowTable(page: Page) {
  await gotoTable(page, "audit_log");
  const thumb = page.locator(".as-window-scrollbar-thumb");
  await expect(thumb).toBeVisible();
  /** The first row in view. */
  const first = async () =>
    Number(await page.getByRole("scrollbar").first().getAttribute("aria-valuenow"));
  const box = async () => (await thumb.boundingBox())!;
  const { y } = await box();
  /** Waits until the thumb is `down` px below its first place: it moves once per frame. */
  const reaches = (down: number) =>
    expect.poll(async () => Math.abs((await box()).y - y - down)).toBeLessThan(2);
  return { first, box, reaches };
}

test("56.1 the thumb stays where the mouse has dropped it", async ({ page }) => {
  const { box, first, reaches } = await openWindowTable(page);
  const from = await box();
  const x = from.x + from.width / 2;
  const y = from.y + from.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 100, { steps: 6 });
  await reaches(100);
  const reached = await first();
  expect(reached).toBeGreaterThan(5);
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect(await first()).toBe(reached);
  await reaches(100);
});

test.describe("a finger", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: MOBILE_VIEWPORT });
  test.skip(({ browserName }) => browserName !== "chromium", "touches are sent through CDP");

  test("56.2 drags the thumb from beside it, and a tap on it moves nothing", async ({ page }) => {
    const { box, first, reaches } = await openWindowTable(page);
    const finger = await newFinger(page);
    const thumb = await box();
    const from = { x: thumb.x - 8, y: thumb.y + thumb.height / 2 };
    await finger.down(from);
    await finger.moveTo({ x: from.x, y: from.y + 150 });
    await reaches(150);
    expect(await first()).toBeGreaterThan(5);
    await finger.moveTo({ x: from.x, y: from.y + 50 });
    await reaches(50);
    const dropped = await first();
    await finger.up();
    const now = await box();
    await page.touchscreen.tap(now.x + now.width / 2, now.y + 4);
    await page.waitForTimeout(200);
    expect(await first()).toBe(dropped);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });
});
