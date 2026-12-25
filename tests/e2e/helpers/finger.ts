import type { Page } from "@playwright/test";

interface Point {
  x: number;
  y: number;
}

/**
 * A finger as the browser gets it from the screen: it scrolls, and the page gets `pointercancel`
 * then. Chromium only, in a context with `hasTouch`.
 */
export async function newFinger(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  let at: Point = { x: 0, y: 0 };
  const send = (type: "touchStart" | "touchMove" | "touchEnd" | "touchCancel", points: Point[]) =>
    cdp.send("Input.dispatchTouchEvent", {
      type,
      touchPoints: points.map((point, id) => ({ ...point, id })),
    });
  return {
    async down(point: Point) {
      at = point;
      await send("touchStart", [at]);
    },
    async moveTo(point: Point, steps = 12) {
      const from = at;
      for (let step = 1; step <= steps; step++) {
        const part = step / steps;
        at = { x: from.x + (point.x - from.x) * part, y: from.y + (point.y - from.y) * part };
        await send("touchMove", [at]);
      }
    },
    /** A second finger on the screen, beside the first. */
    second: (point: Point) => send("touchStart", [at, point]),
    up: () => send("touchEnd", []),
    cancel: () => send("touchCancel", []),
  };
}
