// A window table with the markup of an app, whose rows keep their elements while it scrolls
// (`packages/react-demo/src/pages/own-window.tsx`): what is in a row is that of its record.

import { expect, test, type Page } from "../fixtures";

/** What each row on the page says: its first cell, and where its links lead. */
const rowsOf = (page: Page) =>
  page.locator("tbody tr").evaluateAll((rows) =>
    rows.map((row) => ({
      id: row.querySelector("td")?.textContent,
      links: [...row.querySelectorAll("a")].map((link) => link.getAttribute("href")),
    })),
  );
const saying = (ids: string[]) =>
  ids.map((id) => ({ id, links: [`/people/${id}`, `mailto:${id}@example.com`] }));

test("each row has its own links after every scroll", async ({ page }) => {
  await page.goto("/own-window");
  const rows = page.locator("tbody tr");
  await expect(rows.first()).toContainText("Person 0");
  await rows.first().evaluate((row) => row.setAttribute("data-first", ""));
  await rows.first().hover();
  const first = rows.first().locator("td").first();
  // One step of the wheel is one row: ten down, and up again.
  const steps = [...Array.from({ length: 10 }, (_, i) => i + 1), 9, 8, 7, 6, 5, 4, 3, 2, 1, 0];
  let at = 0;
  for (const to of steps) {
    await page.mouse.wheel(0, to > at ? 100 : -100);
    await expect(first).toHaveText(`r${to}`);
    const said = await rowsOf(page);
    expect(said.length).toBeGreaterThanOrEqual(8);
    expect(said).toEqual(saying(said.map((_, i) => `r${to + i}`)));
    at = to;
  }
  // The same elements all along.
  await expect(rows.first()).toHaveAttribute("data-first", "");
});
