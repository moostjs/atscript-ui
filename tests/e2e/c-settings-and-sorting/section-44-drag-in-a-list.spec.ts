// Section 44: the rows of a list in the settings are dragged where they are dropped, each time.

import { expect, test } from "../fixtures";
import { gotoTable, openConfigDialog } from "../helpers";

test("44.1 a second drag lands where it is dropped, as the first did", async ({ page }) => {
  await gotoTable(page, "users");
  const dialog = await openConfigDialog(page, "columns");
  const rows = dialog.locator("[role=option]");
  const labels = async () =>
    (await rows.locator(".as-config-field-label-text").allTextContents()).slice(0, 4);
  expect(await labels()).toEqual(["Id", "Username", "Email", "Role"]);
  /** Drops the first row below the middle of the third. */
  async function dragDown() {
    const grip = (await rows.first().locator(".as-orderable-list-grip").boundingBox())!;
    const third = (await rows.nth(2).boundingBox())!;
    await page.mouse.move(grip.x + 4, grip.y + 4);
    await page.mouse.down();
    await page.mouse.move(third.x + 20, third.y + third.height * 0.8, { steps: 8 });
    await page.mouse.up();
  }
  await dragDown();
  await expect.poll(labels).toEqual(["Username", "Email", "Id", "Role"]);
  await dragDown();
  await expect.poll(labels).toEqual(["Email", "Id", "Username", "Role"]);
});
