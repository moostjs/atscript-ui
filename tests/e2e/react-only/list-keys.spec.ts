// The keys in the popup of a picker that has buttons below its list. The popup is in the page right
// after its input, so Tab goes through it and out of it; Radix, which places it, would send Tab from
// the last button back to the first.

import { expect, test, type Page } from "../fixtures";

/** Safari's Tab goes to inputs alone; with Option it goes to buttons too. */
const tabOf = (browser: string) => (browser === "webkit" ? "Alt+Tab" : "Tab");

async function open(page: Page, path: string, label: string) {
  await page.goto(`/forms-demo/${path}`);
  await page.waitForLoadState("networkidle");
  const shell = page.locator(".as-default-field", {
    has: page.locator(".as-field-label", { hasText: new RegExp(`^${label}$`) }),
  });
  const input = shell.getByRole("combobox");
  await input.click();
  await expect(shell.getByRole("option").first()).toBeVisible();
  return { shell, input, list: shell.getByRole("listbox") };
}

test("Tab goes through the buttons below a multi-select and out, which closes it", async ({
  page,
  browserName,
}) => {
  const tab = tabOf(browserName);
  const { shell, list } = await open(page, "error-dismissal", "Roles");
  await shell.getByRole("option", { name: "Admin" }).click();
  // The input's own "×", then the buttons below the list.
  for (const name of ["Clear selection", "Select all", "Clear"]) {
    await page.keyboard.press(tab);
    await expect(shell.getByRole("button", { name, exact: true })).toBeFocused();
  }
  await page.keyboard.press(`Shift+${tab}`);
  await expect(shell.getByRole("button", { name: "Select all" })).toBeFocused();
  await expect(list).toBeVisible();
  await page.keyboard.press(tab);
  await page.keyboard.press(tab);
  await expect(list).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Save" })).toBeFocused();
});

test("Escape on a button below the list gives the focus back to the input", async ({ page }) => {
  const { shell, input, list } = await open(page, "error-dismissal", "Roles");
  await shell.getByRole("button", { name: "Select all" }).focus();
  // Pressed, it is disabled, and the input has the focus again.
  await page.keyboard.press("Enter");
  await expect(shell.getByRole("option", { selected: true })).toHaveCount(3);
  await expect(input).toBeFocused();
  await shell.getByRole("button", { name: "Clear", exact: true }).focus();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(input).toBeFocused();
});

test("both keys, for an app's own button below the list of a reference field", async ({
  page,
  browserName,
}) => {
  const { shell, input, list } = await open(page, "list-button", "Value");
  const button = shell.getByRole("button", { name: "See all" });
  await button.focus();
  await page.keyboard.press("Enter");
  await expect(shell.getByRole("button", { name: "Seen all" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(input).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await button.or(shell.getByRole("button", { name: "Seen all" })).focus();
  await page.keyboard.press(tabOf(browserName));
  await expect(list).toHaveCount(0);
  await expect(shell.locator(":focus")).toHaveCount(0);
});
