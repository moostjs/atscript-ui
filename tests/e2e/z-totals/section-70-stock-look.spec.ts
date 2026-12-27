// Section 70: the stock look: numbers end at one place in a form and stand below the names of their
// columns in a table, all selects have an arrow, and a dialog is as high as what is in it.
// Read-only. The same file for Vue and React.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  addFilterPill,
  clickColumnHeader,
  commitPillInput,
  gotoTable,
  MOBILE_VIEWPORT,
  pickSort,
  setTextSize,
} from "../helpers";

test.use({ timezoneId: "UTC", locale: "en-US" });

const SCREENS = {
  "a screen": { viewport: { width: 1280, height: 800 } },
  "a phone": { viewport: MOBILE_VIEWPORT, hasTouch: true, isMobile: true },
};
const right = async (part: Locator) => {
  const { x, width } = (await part.boundingBox())!;
  return x + width;
};
/** From the right edge of the control to its last digit, or to the letters of a text on the left. */
const spaceBehind = (input: Locator, shell: string) =>
  input.evaluate((el, selector) => {
    const field = el as HTMLInputElement;
    const style = getComputedStyle(field);
    const text = document.createElement("span");
    text.style.font = style.font;
    text.style.position = "absolute";
    text.textContent = field.value;
    document.body.append(text);
    const { width } = text.getBoundingClientRect();
    text.remove();
    const box = field.getBoundingClientRect();
    const start = parseFloat(style.borderLeftWidth) + parseFloat(style.paddingLeft);
    const end = parseFloat(style.borderRightWidth) + parseFloat(style.paddingRight);
    const last = style.textAlign === "right" ? box.right - end : box.left + start + width;
    return (el.closest(selector) ?? el).getBoundingClientRect().right - last;
  }, shell);

for (const [name, options] of Object.entries(SCREENS)) {
  test.describe(`on ${name}`, () => {
    test.use(options);

    test("70.1 a number and an amount end where a text input would, in one font", async ({
      page,
    }) => {
      await page.goto("/forms-demo/adornments");
      const plain = async (title: string) => {
        const section = page.locator(
          `details:has(> summary :is(.as-collapsible-title,.as-collapsible-title-nested):text-is("${title}"))`,
        );
        if ((await section.getAttribute("open")) === null)
          await section.locator("> summary").click();
        return section.locator(".as-default-field").first();
      };
      const number = (await plain("Numbers")).locator("input");
      const amount = (await plain("Decimals")).locator(".as-decimal");
      const decimals = amount.locator(".as-decimal-decimal");
      await number.fill("3");
      await amount.locator(".as-decimal-integer").fill("1249");
      await decimals.fill("50");
      await page.keyboard.press("Tab");
      for (const size of [13, 16, 20]) {
        await setTextSize(page, size);
        const behind = await spaceBehind(number, "input");
        const padding = await number.evaluate((el) =>
          parseFloat(getComputedStyle(el).paddingRight),
        );
        expect(behind, `at ${size} px`).toBeCloseTo(padding + 1, 0);
        // The room behind the digits is that of the browser's own arrows: none.
        const room = await number.evaluate(
          (el: HTMLInputElement) => getComputedStyle(el).appearance,
        );
        expect(room).toBe("textfield");
        const behindAmount = await spaceBehind(decimals, ".as-decimal");
        expect(Math.abs(behindAmount - behind), `at ${size} px`).toBeLessThan(1.6);
      }
      const font = (el: Locator) => el.evaluate((e) => getComputedStyle(e).fontFamily);
      expect(await font(number)).toBe(await font(decimals));
      // The arrow keys count as before.
      await number.press("ArrowUp");
      await expect(number).toHaveValue("4");
    });

    test("70.2 the filter dialog is as high as its conditions, and its top stays", async ({
      page,
    }) => {
      await gotoTable(page, "products");
      const pill = await addFilterPill(page, "Price");
      await commitPillInput(pill, "10...200");
      await pill.locator(".as-filter-field-f4").click();
      const dialog = page.locator(".as-filter-dialog-content");
      await expect(dialog.locator(".as-filter-condition-row")).toHaveCount(1);
      const arrow = dialog.locator(".as-select-wrap .as-select-caret");
      await expect(arrow).toBeVisible();
      expect(await right(arrow)).toBeLessThan(await right(dialog.locator("select").first()));
      const before = (await dialog.boundingBox())!;
      const { height } = page.viewportSize()!;
      if (name === "a phone") {
        expect(before.height).toBe(height);
        return;
      }
      expect(before.height).toBeLessThan(height * 0.55);
      const add = dialog.locator(".as-filter-add-condition").last();
      await add.click();
      const after = (await dialog.boundingBox())!;
      expect(after.y).toBeCloseTo(before.y, 0);
      expect(after.height).toBeGreaterThan(before.height);
      for (let i = 0; i < 16; i++) await add.click();
      const full = (await dialog.boundingBox())!;
      expect(full.y).toBeCloseTo(before.y, 0);
      expect(full.height).toBeLessThanOrEqual(height * 0.7 + 1);
      await expect(dialog.locator(".as-filter-btn-apply")).toBeInViewport();
      await page.keyboard.press("Escape");

      // With a list in it the height is that one, whatever the list holds.
      const category = await addFilterPill(page, "Category");
      await category.locator(".as-filter-field-f4").click();
      await expect(dialog).toBeVisible();
      const open = (await dialog.boundingBox())!;
      await expect(dialog.locator("tbody tr td").first()).toBeVisible();
      expect(await dialog.boundingBox()).toEqual(open);
      await dialog.locator(".as-filter-value-help-search").fill("zzzz");
      await expect(dialog.locator(".as-vh-empty")).toBeVisible();
      expect(await dialog.boundingBox()).toEqual(open);
      await dialog.getByRole("tab", { name: /^Conditions/u }).click();
      expect(await dialog.boundingBox()).toEqual(open);
      expect(open.height).toBeCloseTo(full.height, 0);
      expect(open.y).toBeCloseTo(full.y, 0);
    });

    test("70.3 the name of a column of numbers ends where its numbers do, its marks before it", async ({
      page,
    }) => {
      await gotoTable(page, "products");
      const { label, marks, cell } = await numberColumn(page, "price");
      const endOf = (part: Locator) =>
        part.evaluate((el) => {
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getBoundingClientRect().right;
        });
      for (const size of [13, 20]) {
        await setTextSize(page, size);
        expect(Math.abs((await endOf(label)) - (await endOf(cell))), `${size} px`).toBeLessThan(
          1.6,
        );
        expect(await right(marks)).toBeLessThanOrEqual((await label.boundingBox())!.x);
      }
      await clickColumnHeader(page, "price");
      await pickSort(page, "desc");
      await expect(marks.locator(".i-as-arrow-down")).toBeVisible();
      expect(await right(marks)).toBeLessThanOrEqual((await label.boundingBox())!.x);
    });
  });
}

test("70.5 the × of a picked record is our icon, and is there to be seen", async ({ page }) => {
  await page.goto("/forms-demo/value-help");
  await page.locator(".as-ref-input").first().click();
  await page.locator(".as-ref-item").first().click();
  const icon = page.locator(".as-ref-clear .i-as-close").first();
  const { width, height } = (await icon.boundingBox())!;
  expect(width).toBeGreaterThan(10);
  expect(height).toBeCloseTo(width, 0);
});

async function numberColumn(page: Page, path: string) {
  const main = page.locator("table[data-as-main-table]");
  const head = main.locator(`th[data-column-path="${path}"]`);
  await head.scrollIntoViewIfNeeded();
  const index = await head.evaluate((el) => [...el.parentElement!.children].indexOf(el));
  return {
    label: head.locator(".as-th-label"),
    marks: head.locator(".as-th-indicators"),
    cell: main.locator("tbody tr").first().locator("td").nth(index),
  };
}

test("70.4 the arrow of the kind of a condition has the text colour of its field, light and dark", async ({
  page,
}) => {
  await gotoTable(page, "products");
  const pill = await addFilterPill(page, "Price");
  await pill.locator(".as-filter-field-f4").click();
  const caret = page.locator(".as-filter-dialog-content .as-select-caret").first();
  for (const dark of [false, true]) {
    await page.evaluate((on) => document.documentElement.classList.toggle("dark", on), dark);
    const colors = await caret.evaluate((el) =>
      [el, el.previousElementSibling!].map((one) =>
        getComputedStyle(one).color.match(/\d+/gu)!.slice(0, 3).map(Number),
      ),
    );
    colors[0]!.forEach((part, i) => expect(Math.abs(part - colors[1]![i]!)).toBeLessThan(12));
  }
});
