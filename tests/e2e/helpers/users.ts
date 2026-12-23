import { expect, type Page } from "@playwright/test";

import { columnCellIndex, rowByCellText } from "./rows";
import { gotoTable } from "./table";

/**
 * What an admin sees of one user: the row whose `column` has `text`, and its other cells. In the
 * table at `/users`.
 */
export async function expectUserRow(
  page: Page,
  column: "email" | "username",
  text: string,
  cells: Record<string, string | RegExp>,
): Promise<void> {
  if (!new URL(page.url(), "http://localhost").pathname.endsWith("/users")) {
    await gotoTable(page, "users");
  }
  const table = page.locator("table[data-as-main-table]");
  await expect(table).toBeVisible();
  const index = await columnCellIndex(table, column);
  // The table asks anew after a pause, 700 to 1200 ms: wait for the row and not for one answer.
  await expect.poll(async () => await rowByCellText(table, index, text).count()).toBeGreaterThan(0);
  const row = rowByCellText(table, index, text).first();
  for (const [name, expected] of Object.entries(cells)) {
    const cell = row.locator("td").nth(await columnCellIndex(table, name));
    await expect(cell).toContainText(expected);
  }
}
