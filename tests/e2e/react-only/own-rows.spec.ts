// A table over rows the page holds, with inputs in its cells
// (`packages/react-demo/src/pages/own-rows.tsx`): the page and the table say the same in every
// commit, and what a cell keeps goes with its row.

import { expect, test, type Locator } from "../fixtures";

const caret = (input: Locator) =>
  input.evaluate((element) => (element as HTMLInputElement).selectionStart);

test("a letter typed into the middle of a name keeps the caret", async ({ page }) => {
  await page.goto("/own-rows");
  const name = page.getByLabel("Name of r1");
  await name.click();
  await name.evaluate((element) => (element as HTMLInputElement).setSelectionRange(0, 0));
  await name.pressSequentially("Dr. ");
  expect(await caret(name)).toBe(4);
  await expect(name).toHaveValue("Dr. Person 1");
  await expect(page.locator("output")).toHaveText(
    "Person 0, Dr. Person 1, Person 2, Person 3, Person 4",
  );
});

test("a page without rows yet, `data ?? []`, reads the table next to it", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/own-rows");
  await page.getByRole("button", { name: "Take the rows away" }).click();
  await expect(page.getByRole("heading")).toHaveText("0 people");
  await page.getByRole("button", { name: "Bring them back" }).click();
  await expect(page.getByRole("heading")).toHaveText("5 people");
  expect(errors).toEqual([]);
});

test("what is typed into a cell goes with its row, with the focus", async ({ page }) => {
  await page.goto("/own-rows");
  const note = page.getByLabel("Note of r1");
  await note.fill("call back");
  await page.getByLabel("Name of r1").focus();
  await page.getByRole("button", { name: "Add one on top" }).click();
  await expect(page.getByRole("heading")).toHaveText("6 people");
  await expect(note).toHaveValue("call back");
  await expect(page.getByLabel("Note of r0")).toHaveValue("");
  // Sorted by name from the end: the rows change their places.
  const header = page.getByRole("columnheader", { name: "Name" });
  await header.getByRole("button").click();
  await page.getByRole("menuitem", { name: "Descending" }).click();
  await expect(header).toHaveAttribute("aria-sort", "descending");
  const ids = page.locator("tbody tr td:first-child");
  await expect(ids).toHaveText(["r4", "r3", "r2", "r1", "r0"]);
  await expect(note).toHaveValue("call back");
});

test("a row keeps the focus in its input while others come before it", async ({ page }) => {
  await page.goto("/own-rows");
  const note = page.getByLabel("Note of r1");
  await note.focus();
  await page
    .getByRole("button", { name: "Add one on top" })
    .evaluate((button) => (button as HTMLButtonElement).click());
  await expect(page.getByRole("heading")).toHaveText("6 people");
  await expect(note).toBeFocused();
});
