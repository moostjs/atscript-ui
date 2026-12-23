// Section 35 — where the focus goes in a multiselect when the button that had it is gone: "Clear
// selection" is removed with the selection, a chip's button with its chip, and the buttons below
// the list are disabled by what they do.

import { expect, type Page, test } from "../fixtures";

async function open(page: Page, ...picked: string[]) {
  await page.goto("/forms-demo/array-showcase");
  await page.waitForLoadState("networkidle");
  const field = page.locator(".as-multi-select-field", {
    has: page.locator(".as-field-label", { hasText: /^Frameworks$/ }),
  });
  const input = field.getByRole("combobox");
  const list = page.getByRole("listbox");
  await input.click();
  for (const name of picked) await page.getByRole("option", { name, exact: true }).click();
  const chips = field.locator(".as-multi-select-chip");
  await expect(chips).toHaveCount(picked.length);
  const remove = (label: string) =>
    chips.filter({ hasText: label }).locator(".as-multi-select-chip-remove");
  return { field, input, list, chips, remove };
}

test("Clear selection: to the input, which stays closed", async ({ page }) => {
  const { field, input, list, chips } = await open(page, "react", "vue");
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  const clear = field.getByRole("button", { name: "Clear selection" });
  await clear.click();
  await expect(chips).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(list).toHaveCount(0);

  for (const key of ["Enter", "Space"]) {
    await page.keyboard.press("ArrowDown");
    await page.getByRole("option", { name: "react", exact: true }).click();
    await page.keyboard.press("Escape");
    await clear.focus();
    await page.keyboard.down(key);
    if (key === "Enter") {
      // Held, it goes on in the input it moved to: there it would submit the form.
      for (let i = 0; i < 3; i++) await page.keyboard.down(key);
    }
    await page.keyboard.up(key);
    await expect(chips).toHaveCount(0);
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(list).toHaveCount(0);
  }
  await expect(page.locator(".as-error-slot[role=alert]")).toHaveCount(0);
  // It is an input as any other: typing opens its list.
  await page.keyboard.type("v");
  await expect(list).toBeVisible();
});

test("Select all and Clear below the list: to the input, and the list stays open", async ({
  page,
}) => {
  const { input, list, chips } = await open(page, "react");
  const selectAll = page.getByRole("button", { name: "Select all" });
  const clear = page.getByRole("button", { name: "Clear", exact: true });
  await selectAll.click();
  await expect(chips).toHaveCount(4);
  await expect(input).toBeFocused();
  await expect(list).toBeVisible();
  await clear.focus();
  await page.keyboard.press("Enter");
  await expect(chips).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(list).toBeVisible();
  await selectAll.focus();
  await page.keyboard.press("Space");
  await expect(chips).toHaveCount(4);
  await expect(input).toBeFocused();
  // The list goes on from the keyboard, as when the user opened it.
  await page.keyboard.press("Escape");
  await expect(list).toHaveCount(0);
  await expect(input).toBeFocused();
});

test("a chip's button: to that of the next chip, else of the one before, else to the input", async ({
  page,
}) => {
  const { input, list, chips, remove } = await open(page, "react", "vue", "svelte", "angular");
  await page.keyboard.press("Escape");
  await remove("vue").click();
  await expect(chips).toHaveCount(3);
  await expect(remove("svelte")).toBeFocused();
  // Held, Enter removes this one only.
  for (let i = 0; i < 3; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  await expect(chips).toHaveCount(2);
  await expect(remove("angular")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(remove("react")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(chips).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(list).toHaveCount(0);
});
