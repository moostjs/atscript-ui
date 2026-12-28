// Amounts stored in the smallest unit of their currency (`@db.amount.minor`): the pages show and
// take the main unit, the data, the requests and the address have the stored number.

import type { Request } from "@playwright/test";
import { expect, test, type Page } from "../fixtures";
import { commitPillInput, gotoTable, MOBILE_VIEWPORT, pillByLabel, resetSeed } from "../helpers";

const amount = (page: Page, label: string) => {
  const field = page.locator(".as-default-field", { hasText: label });
  return {
    field,
    integer: field.locator(".as-decimal-integer"),
    decimals: field.locator(".as-decimal-decimal"),
    prefix: field.locator(".as-prefix"),
  };
};
const isPages = (r: Request) => /\/payments\/pages\?/.test(r.url());

test.describe("Section 55 — amounts in cents, in a form", () => {
  test("typed and pasted in the main unit, kept when the currency changes", async ({ page }) => {
    await page.goto("/forms-demo/measurements");
    await page.waitForLoadState("networkidle");
    const preview = page.getByTestId("measurements-preview");
    const total = amount(page, "Sum in cents");
    const currency = page.getByLabel("Currency", { exact: true });

    // Without a currency nobody knows what a number means.
    await expect(total.field).toContainText("Choose a currency first");
    await expect(total.integer).toHaveAttribute("readonly", "");
    await currency.selectOption("EUR");
    await expect(total.prefix).toHaveText("€");
    await total.integer.click();
    await page.keyboard.type("1234.56");
    await expect(preview).toContainText('"sumInCents": 123456');
    await expect(total.decimals).toHaveValue("56");

    // Yen have no decimals: the rest is cut, the amount is no other one.
    await currency.selectOption("JPY");
    await expect(preview).toContainText('"sumInCents": 1234');
    await expect(total.decimals).toHaveCount(0);
    await currency.selectOption("BHD");
    await expect(preview).toContainText('"sumInCents": 1234000');
    await expect(total.decimals).toHaveValue("000");

    // A `long` is exact beyond what a number holds.
    const balance = amount(page, "Balance in cents");
    await balance.integer.click();
    await page.keyboard.type("90071992547409.93");
    await expect(preview).toContainText('"balanceInCents": "9007199254740993"');
    // Pasted, by an event: the clipboard of the machine stays as it is.
    await balance.integer.evaluate((el) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", "1.234,50 €");
      el.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }),
      );
    });
    await expect(preview).toContainText('"balanceInCents": "123450"');
    await balance.integer.focus();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("-0.05");
    await expect(preview).toContainText('"balanceInCents": "-5"');
  });
});

test.describe("Section 55 — amounts in cents, with a finger", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: MOBILE_VIEWPORT });

  test("the wider decimals leave the border to be seen", async ({ page }) => {
    await page.goto("/forms-demo/measurements");
    await page.waitForLoadState("networkidle");
    const total = amount(page, "Sum in cents");
    const box = total.field.locator(".as-decimal");
    /** The darkest of the pixels at the left and at the right edge, at half height. */
    const edges = async () => {
      await box.scrollIntoViewIfNeeded();
      const png = (await box.screenshot()).toString("base64");
      return page.evaluate(async (data) => {
        const image = new Image();
        image.src = `data:image/png;base64,${data}`;
        await image.decode();
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d")!;
        context.drawImage(image, 0, 0);
        const darkest = (x: number) => {
          const { data: rgba } = context.getImageData(x, Math.round(image.height / 2), 3, 1);
          return Math.min(...[0, 4, 8].map((at) => rgba[at]! + rgba[at + 1]! + rgba[at + 2]!));
        };
        return { left: darkest(0), right: darkest(image.width - 3) };
      }, png);
    };
    for (const [currency, scale] of [
      ["JPY", 0],
      ["EUR", 2],
      ["BHD", 3],
    ] as const) {
      await page.getByLabel("Currency", { exact: true }).selectOption(currency);
      await expect(total.decimals).toHaveCount(scale ? 1 : 0);
      for (const px of [13, 16]) {
        // Phones zoom into an input with a smaller text: apps give only the inputs 16 px.
        await page.addStyleTag({ content: `input { font-size: ${px}px !important }` });
        // The digits of some fonts are half as wide.
        for (const width of scale ? [scale, scale / 2] : [0]) {
          if (scale) {
            await total.decimals.evaluate(
              (el, value) => el.style.setProperty("--as-decimal-scale", String(value)),
              width,
            );
          }
          const { left, right } = await edges();
          expect(left, "a border at the left").toBeLessThan(740);
          expect(right, `${currency}, ${px} px, ${width} ch`).toBe(left);
        }
      }
    }
  });
});

test.describe.serial("Section 55 — amounts in cents, in a table", () => {
  test.beforeAll(resetSeed);
  test.afterAll(resetSeed);

  test("cells, the filter that asks for a currency first, and the address", async ({ page }) => {
    await gotoTable(page, "payments");
    const row = (reference: string) =>
      page.locator("table[data-as-main-table] tbody tr", { hasText: reference });
    await expect(row("Coffee beans")).toContainText("€19.99");
    await expect(row("Train to Kyoto")).toContainText("¥1,999");
    await expect(row("Dates from Kuwait")).toContainText(/KWD\s12\.345/);
    await expect(row("Refund")).toContainText("€90,071,992,547,409.93");

    const input = pillByLabel(page, "Amount").locator(".as-filter-field-search");
    await expect(input).toHaveAttribute("placeholder", "Filter by one currency first");
    await expect(input).toHaveAttribute("readonly", "");
    await commitPillInput(pillByLabel(page, "Currency"), "=EUR");
    await expect(input).not.toHaveAttribute("readonly", "");

    const asked = page.waitForRequest((r) => isPages(r) && r.url().includes("amount"));
    await commitPillInput(pillByLabel(page, "Amount"), "10...20");
    expect(decodeURIComponent((await asked).url())).toMatch(
      /amount.*1000.*2000|1000.*amount.*2000/,
    );
    await expect(row("Coffee beans")).toBeVisible();
    await expect(row("Rent")).toHaveCount(0);
    await expect(pillByLabel(page, "Amount").locator(".as-filter-field-chip")).toContainText(
      "10.00",
    );
    await expect.poll(() => decodeURIComponent(page.url())).toMatch(/1000.*2000/);
    // The link opens the same rows, with the amounts of a user in the chip.
    await page.reload();
    await expect(row("Coffee beans")).toBeVisible();
    await expect(row("Rent")).toHaveCount(0);
    await expect(pillByLabel(page, "Amount").locator(".as-filter-field-chip")).toContainText(
      "10.00",
    );
  });

  test("a stored amount is edited in the main unit and saved as a whole number", async ({
    page,
  }) => {
    await page.goto("/payments/2/edit");
    const total = amount(page, "Amount");
    await expect(total.integer).toHaveValue("19");
    await expect(total.decimals).toHaveValue("99");
    await total.integer.click();
    await page.keyboard.press("ControlOrMeta+a");
    await page.keyboard.type("20.5");
    const saved = page.waitForRequest(
      (r) => r.method() === "PATCH" || (r.method() === "PUT" && r.url().includes("payments")),
    );
    await page.keyboard.press("Enter");
    expect((await saved).postDataJSON()).toMatchObject({ amount: 2050 });
    await gotoTable(page, "payments");
    await expect(
      page.locator("table[data-as-main-table] tbody tr", { hasText: "Coffee beans" }),
    ).toContainText("€20.50");
  });
});
