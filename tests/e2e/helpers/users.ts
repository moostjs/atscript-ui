import { expect, type Page } from "@playwright/test";

import { APP } from "../global-setup";
import { columnCellIndex, rowByCellText } from "./rows";
import { gotoTable } from "./table";

/**
 * What an admin sees of one user: the row whose `column` has `text`, and its other cells. In the
 * table at `/users`; the React demo has no tables yet, so there it is the row the server gives one.
 */
export async function expectUserRow(
  page: Page,
  column: "email" | "username",
  text: string,
  cells: Record<string, string | RegExp>,
): Promise<void> {
  if (APP === "react") {
    const query = "$select=username,email,status,roleId&$page=1&$size=200";
    const row = async () => {
      const res = await page.request.get(`/api/db/tables/users/pages?${query}`);
      const { data } = (await res.json()) as { data: Record<string, unknown>[] };
      return data.find((user) => user[column] === text);
    };
    await expect.poll(row).toBeTruthy();
    const found = (await row())!;
    for (const [name, expected] of Object.entries(cells)) {
      const value = String(found[name]);
      if (typeof expected === "string") expect(value).toContain(expected);
      else expect(value).toMatch(expected);
    }
    return;
  }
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
