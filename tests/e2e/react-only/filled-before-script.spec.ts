// What the user, or the browser's autofill, fills in before the page's script runs is the form's.

import { expect, test, type Page } from "../fixtures";

/** The server's page alone; `run` lets the script come. */
async function gotoWithoutScript(page: Page, path: string) {
  let run!: () => void;
  const waiting = new Promise<void>((resolve) => (run = resolve));
  await page.route("**/*", async (route) => {
    if (route.request().resourceType() === "script") await waiting;
    await route.continue();
  });
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  await page.goto(path, { waitUntil: "commit" });
  return { run, errors };
}

test("a new form takes over what was filled in before its script ran", async ({ page }) => {
  const { run, errors } = await gotoWithoutScript(page, "/forms-demo/dynamic-form");
  const name = page.getByLabel("First Name");
  await name.fill("Grace");
  await page.getByLabel("Bringing a plus-one?").check();
  const email = page.getByRole("textbox", { name: "Email" });
  await email.click();
  await page.keyboard.type("grace@example.com");
  for (let i = 0; i < 4; i++) await page.keyboard.press("ArrowLeft");
  run();

  await expect(page.getByText("Confirmation will be sent to this address for Grace")).toBeVisible();
  const preview = page.getByTestId("dynamic-form-preview");
  await expect(preview).toContainText('"firstName": "Grace"');
  await expect(preview).toContainText('"email": "grace@example.com"');
  await expect(preview).toContainText('"hasPlusOne": true');
  await expect(name).toHaveValue("Grace");
  // The user goes on where the caret was.
  await page.keyboard.type("!");
  await expect(email).toHaveValue("grace@example!.com");
  expect(errors).toEqual([]);
});

test("in the form of a record it is an edit, and the rest is not", async ({ page }) => {
  const { run, errors } = await gotoWithoutScript(page, "/forms-demo/change-tracking");
  const form = page.getByTestId("change-tracking-form");
  await form.getByLabel("Status").selectOption("shipped");
  await form.getByLabel(/^Notes/).fill("Ring twice");
  run();
  await expect
    .poll(async () => JSON.parse((await page.getByTestId("live-patch").textContent())!))
    .toEqual({ status: "shipped", notes: "Ring twice", $cas: { version: 7 } });
  expect(errors).toEqual([]);
});
