// Section 51: the form of an action keeps the rules of every form.

import { expect, test } from "../fixtures";
import {
  awaitActionFormReady,
  clickRowMenuItem,
  gotoTable,
  openRowActionsMenu,
  userRowByName,
} from "../helpers";
import type { Page } from "@playwright/test";

const RUN = "**/actions/resend-invite";

async function openResend(page: Page) {
  await gotoTable(page, "users");
  const row = await userRowByName(page.locator("table[data-as-main-table]"), "eve");
  await clickRowMenuItem(await openRowActionsMenu(page, row), "Resend");
  const form = await awaitActionFormReady(page);
  await expect(form.locator(".as-ref-input")).toBeFocused();
  return form;
}

/** Holds the runs of the action back until `answer`. */
async function holdRuns(page: Page) {
  const bodies: string[] = [];
  const waiting: (() => void)[] = [];
  await page.route(RUN, async (route) => {
    bodies.push(route.request().postData() ?? "");
    await new Promise<void>((resolve) => waiting.push(resolve));
    await route.continue();
  });
  return { bodies, answer: () => waiting.forEach((resolve) => resolve()) };
}

test("51.1 Enter picks only a result of the typed text, and then submits", async ({ page }) => {
  await page.route(/\/cities\/query\?/, async (route) => {
    if (/ham/i.test(route.request().url())) await new Promise((r) => setTimeout(r, 600));
    await route.continue();
  });
  const { bodies, answer } = await holdRuns(page);
  const form = await openResend(page);
  const input = form.locator(".as-ref-input");
  const items = form.locator(".as-ref-item");
  await input.click();
  await expect(items).not.toHaveCount(0);
  await page.keyboard.type("hamburg");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await expect(input).toHaveValue("hamburg");
  await expect(items).toHaveCount(1);
  await expect(items).toHaveAttribute("data-highlighted", "");
  await page.keyboard.press("Enter");
  await expect(items).toHaveCount(0);
  await expect(input).toHaveValue("HAM");
  expect(bodies).toEqual([]);
  await page.keyboard.press("Enter");
  await expect.poll(() => bodies.length).toBe(1);
  expect(bodies[0]).toContain('"city":"HAM"');
  answer();
  await expect(form).toHaveCount(0);
});

test("51.2 a form that runs is not submitted again: no button, no Enter", async ({ page }) => {
  const { bodies, answer } = await holdRuns(page);
  const form = await openResend(page);
  const id = await form.locator("form").getAttribute("id");
  expect(await form.locator("form").getAttribute("method")).toBe("post");
  await form.getByLabel("Your password").fill("s3cret-word");
  await page.keyboard.press("Enter");
  await expect.poll(() => bodies.length).toBe(1);
  await page.keyboard.press("Enter");
  // A button of the page for this form.
  await page.evaluate((form) => {
    const button = Object.assign(document.createElement("button"), { type: "submit" });
    button.setAttribute("form", form!);
    document.querySelector(".as-action-form-content")!.append(button);
    button.click();
    button.remove();
  }, id);
  await page.waitForTimeout(100);
  expect(bodies).toHaveLength(1);
  answer();
  await expect(form).toHaveCount(0);
});

test("51.3 a password is not in the HTML of the dialog", async ({ page }) => {
  const form = await openResend(page);
  const password = form.getByLabel("Your password");
  await password.pressSequentially("s3cret-word");
  await expect(password).toHaveValue("s3cret-word");
  expect(await form.evaluate((element) => element.outerHTML)).not.toContain("s3cret-word");
});
