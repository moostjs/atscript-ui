// Section 27b — Optional Fields Showcase, business mode (since 0.1.205).
//
// The same `OptionalFieldsForm` as section 27, rendered by
// `packages/vue-demo/src/client/pages/forms-demo/optional-fields.vue` with
// `?mode=business` → `<AsForm optional-mode="business">` (the library default;
// the page itself pins section 27 to "technical").
//
// Business: an optional scalar renders like a required one — a plain input, no
// "Not set" placeholder, no unset ×. This page is a CREATE form (no
// `mode: "edit"`): an emptied input is unset again, so the key is left out of
// the data and a create would let column defaults apply. A checkbox is clicked,
// not emptied: once clicked it holds `true` / `false`. Optional structures
// (object, arrays, tuple) keep their "Add …" placeholder.

import { expect, test, type Locator, type Page } from "../fixtures";

async function gotoDemo(page: Page) {
  await page.goto("/forms-demo/optional-fields?mode=business");
  await page.waitForLoadState("networkidle");
  await expect(page.getByTestId("optional-fields-form").locator(".as-submit-btn")).toBeVisible();
}

const section = (page: Page): Locator => page.getByTestId("optional-fields-form");

async function readPreview(page: Page): Promise<Record<string, unknown>> {
  const raw = (await page.getByTestId("optional-fields-preview").textContent()) ?? "{}";
  const parsed = JSON.parse(raw) as { value?: Record<string, unknown> };
  return parsed.value ?? {};
}

// A label's accessible name is the label alone: the required-marker `*` is drawn, not announced.
function labelRegex(text: string): RegExp {
  return new RegExp(`^${text}$`);
}

const input = (page: Page, label: string): Locator => section(page).getByLabel(labelRegex(label));

test.describe("Section 27b — optional-fields, business mode", () => {
  test.beforeEach(async ({ page }) => {
    await gotoDemo(page);
  });

  // WHY: the business default renders every optional scalar as a plain input.
  test("every optional scalar is a plain input: no 'Not set', no unset ×; structures keep 'Add'", async ({
    page,
  }) => {
    const form = section(page);
    await expect(form.locator(".as-no-data, .as-no-data-textarea")).toHaveCount(0);
    await expect(form.locator(".as-object-empty-add")).toHaveCount(4);
    for (const label of ["Text", "Email", "Password", "Age", "Bio", "Country \\(select\\)"]) {
      await expect(input(page, label)).toBeVisible();
    }
    // Filled, a business field still offers no unset ×.
    await input(page, "Text").fill("hi");
    await input(page, "Text").blur();
    await expect(form.locator(".as-field-header-row .as-field-remove-btn")).toHaveCount(0);
    expect(await readPreview(page)).toEqual({ text: "hi" });
  });

  // WHY: a create form leaves an emptied optional field out (column defaults apply).
  test("fill + empty each text-like input → the key is left out", async ({ page }) => {
    const cases: Array<[string, string, string, unknown]> = [
      ["Text", "text", "hi", "hi"],
      ["Email", "email", "me@example.com", "me@example.com"],
      ["Password", "password", "secret123", "secret123"],
      ["Age", "age", "25", 25],
      ["Bio", "bio", "Long enough bio", "Long enough bio"],
    ];
    for (const [label, key, typed, value] of cases) {
      const el = input(page, label);
      await el.fill(typed);
      await el.blur();
      await expect.poll(async () => (await readPreview(page))[key], label).toEqual(value);
      await el.fill("");
      await el.blur();
      await expect(el, label).toBeVisible();
      await expect.poll(async () => key in (await readPreview(page)), label).toBe(false);
    }
  });

  // WHY: a business checkbox is never indeterminate; a click writes what it shows (A2).
  test("checkbox: unchecked at start (not mixed), check → true, uncheck → false", async ({
    page,
  }) => {
    const checkbox = section(page).getByRole("checkbox", { name: "I agree to the terms" });
    await expect(checkbox).not.toBeChecked();
    await expect(checkbox).toHaveJSProperty("indeterminate", false);
    await checkbox.check();
    await expect.poll(async () => (await readPreview(page)).agreed).toBe(true);
    await checkbox.uncheck();
    await expect.poll(async () => (await readPreview(page)).agreed).toBe(false);
    await expect(section(page).locator(".as-checkbox-row .as-field-remove-btn")).toHaveCount(0);
  });

  // WHY: without an unset ×, a business optional select empties through its enabled empty option.
  test("select: pick, then the empty option → the key is left out", async ({ page }) => {
    const select = input(page, "Country \\(select\\)");
    const empty = select.locator("option").first();
    await expect(empty).toHaveText("Pick a country");
    await expect(empty).toBeEnabled();
    await select.selectOption("de");
    await expect.poll(async () => (await readPreview(page)).country).toBe("de");
    await select.selectOption({ index: 0 });
    await expect.poll(async () => "country" in (await readPreview(page))).toBe(false);
  });

  // WHY: a radio group renders as in technical mode, minus the unset ×.
  test("radio: pick an option → preview reflects; no unset ×", async ({ page }) => {
    const radiogroup = section(page).locator('[role="radiogroup"][aria-labelledby]');
    await radiogroup.getByLabel("High", { exact: true }).check();
    await expect.poll(async () => (await readPreview(page)).priority).toBe("high");
    await expect(section(page).locator(".as-field-header-row .as-field-remove-btn")).toHaveCount(0);
  });

  // WHY: optional + @meta.required emptied on a create form is unset again — it passes, as the server would.
  test("optional @meta.required fields filled then emptied pass the submit", async ({ page }) => {
    const text = input(page, "Text");
    await text.fill("hi");
    await text.fill("");
    await text.blur();
    const country = input(page, "Country \\(select\\)");
    await country.selectOption("ca");
    await country.selectOption({ index: 0 });
    await section(page).locator(".as-submit-btn").click();
    await expect(section(page).locator(".as-submit-btn")).toBeVisible();
    await expect(section(page).locator(".as-error-slot:not(:empty)")).toHaveCount(0);
    expect(await readPreview(page)).toEqual({});
  });
});
