// A form with the hooks of `@atscript/react-form` alone: none of our components, none of our
// classes (`packages/react-demo/src/pages/own-components.tsx`). It validates, tracks changes,
// follows its rows and is operated by keyboard like one with our components.

import { expect, test, type Page } from "../fixtures";

async function open(page: Page) {
  await page.goto("/forms-demo/own-components");
  await page.waitForLoadState("networkidle");
  const form = page.getByTestId("own-form");
  await expect(form).toBeVisible();
  const sent = async () => JSON.parse((await page.getByTestId("own-sent").textContent()) || "null");
  return { form, sent, send: form.getByRole("button", { name: "Send" }) };
}

test("sends a patch of what changed, and undoes it", async ({ page }) => {
  const { form, sent, send } = await open(page);
  await expect(page.locator("[class*='as-']")).toHaveCount(0);
  await expect(send).toBeDisabled();
  await form.getByLabel("Reference").fill("ORD-2");
  await form.getByLabel("Priority order").check();
  await form.getByLabel("City").fill("Bergen");
  await send.click();
  expect(await sent()).toEqual({
    reference: "ORD-2",
    priority: true,
    address: { city: "Bergen" },
    $cas: { version: 1 },
  });
  await form.getByRole("button", { name: "Undo" }).click();
  await expect(form.getByLabel("Reference")).toHaveValue("ORD-1");
  await expect(form.getByLabel("City")).toHaveValue("Oslo");
  await expect(send).toBeDisabled();
});

test("types into the middle of a text without the caret jumping", async ({ page }) => {
  const { form } = await open(page);
  const reference = form.getByLabel("Reference");
  await reference.focus();
  await reference.evaluate((input: HTMLInputElement) => input.setSelectionRange(3, 3));
  await page.keyboard.type("XYZ");
  await expect(reference).toHaveValue("ORDXYZ-1");
});

test("picks from its own list with the keyboard", async ({ page }) => {
  const { form, sent } = await open(page);
  const status = form.getByRole("combobox", { name: "Status" });
  await status.focus();
  await page.keyboard.press("ArrowDown");
  await expect(form.getByRole("listbox")).toBeVisible();
  await expect(form.getByRole("option", { name: "Draft" })).toHaveAttribute(
    "aria-selected",
    "true",
  );
  await page.keyboard.press("End");
  await page.keyboard.press("ArrowUp");
  await page.keyboard.press("Enter");
  await expect(form.getByRole("listbox")).toHaveCount(0);
  await expect(status).toHaveValue("Shipped");
  // With the list closed the same key submits.
  await page.keyboard.press("Enter");
  expect(await sent()).toEqual({ status: "shipped", $cas: { version: 1 } });
});

test("adds, fills and removes rows, and refuses an empty one", async ({ page }) => {
  const { form, sent, send } = await open(page);
  await form.getByRole("button", { name: "Add line" }).click();
  const second = form.getByRole("group").nth(2);
  await send.click();
  // Each message stands right after the input it is about.
  const errorOf = (label: string) =>
    second.getByLabel(label).locator("xpath=following-sibling::*[@role='alert']");
  await expect(errorOf("SKU")).toHaveText("SKU is required");
  await expect(errorOf("Qty")).toHaveText("Must not be empty");
  expect(await sent()).toBeNull();
  await second.getByLabel("SKU").fill("SKU-2");
  await expect(errorOf("SKU")).toHaveCount(0);
  await expect(errorOf("Qty")).toHaveText("Must not be empty");
  await second.getByLabel("Qty").fill("5");
  await expect(second.getByRole("alert")).toHaveCount(0);
  // The first row goes: the second keeps its data, its input and its place in the patch.
  await form.getByRole("button", { name: "Remove line" }).first().click();
  await expect(form.getByLabel("SKU")).toHaveValue("SKU-2");
  await send.click();
  expect(await sent()).toEqual({
    items: { $remove: [{ sku: "SKU-1" }], $insert: [{ sku: "SKU-2", description: "", qty: 5 }] },
    $cas: { version: 1 },
  });
});
