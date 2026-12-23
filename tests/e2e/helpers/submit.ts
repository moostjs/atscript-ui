import type { Page } from "@playwright/test";

/** Counts the submits of the page's forms from now on; returns how many there were. */
export async function countSubmits(page: Page): Promise<() => Promise<number>> {
  await page.evaluate(() => {
    const counted = window as unknown as { submits: number };
    counted.submits = 0;
    document.addEventListener("submit", () => counted.submits++, true);
  });
  return () => page.evaluate(() => (window as unknown as { submits: number }).submits);
}
