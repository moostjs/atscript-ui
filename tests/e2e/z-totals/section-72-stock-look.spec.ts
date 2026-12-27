// Section 72: the stock look: numbers end at one place in a form and stand below the names of their
// columns in a table, all selects have an arrow, and a dialog is as high as what is in it.
// Read-only. The same file for Vue and React.

import { type Locator, type Page, expect, test } from "../fixtures";
import {
  addFilterPill,
  clickColumnHeader,
  commitPillInput,
  gotoTable,
  MOBILE_VIEWPORT,
  pasteText,
  pickSort,
  setTextSize,
  unevenControls,
} from "../helpers";
import { gotoSales, group, rowsIn } from "./sales-page";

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
    text.style.fontVariantNumeric = style.fontVariantNumeric;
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

    test("72.1 a number and an amount end where a text input would, in one font", async ({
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

    test("72.2 the filter dialog is as high as its conditions, and its top stays", async ({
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

    test("72.3 the name of a column of numbers ends where its numbers do, its marks before it", async ({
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

test("72.4 the × of a picked record is our icon, and is there to be seen", async ({ page }) => {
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

test("72.5 the arrow of the kind of a condition has the text colour of its field, light and dark", async ({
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

/** Every row of controls that a page or a dialog of ours has, each at two sizes of the text. */
async function expectEven(page: Page, scope: Locator, what: string) {
  for (const size of [13, 16]) {
    await setTextSize(page, size);
    expect(await unevenControls(scope), `${what}, ${size} px`).toEqual([]);
  }
  await setTextSize(page, 13);
}

for (const [name, options] of Object.entries(SCREENS)) {
  test.describe(`the controls of a row are equally high on ${name}`, () => {
    test.use(options);
    const main = (page: Page) => page.locator("main");
    const dialog = (page: Page) => page.locator("[role=dialog]");

    test("72.6 above a table: tools, filters, the button for more, the pager", async ({ page }) => {
      await gotoTable(page, "orders-filters", { apiPath: "orders" });
      await page.locator(".demo-built-in-trigger").check();
      const more = page.locator(".as-filters-overflow-trigger");
      await expect(more).toBeVisible();
      await expectEven(page, main(page), "the page");

      // A filter behind it gives it a count, and a message below the field leaves it where it is.
      await more.click();
      const popover = page.locator(".as-filters-overflow");
      await commitPillInput(popover.locator(".as-filter-field").last(), ">10");
      await page.keyboard.press("Escape");
      await expect(more.locator(".as-filters-overflow-badge")).toHaveText("1");
      const field = page.locator(".as-page-filters-row .as-filter-field").first();
      await pasteText(field.locator("input"), "1\n2\nnobody at all\nnobody else");
      await expect(page.locator(".as-filter-field-note").first()).not.toBeEmpty();
      for (const size of [13, 16]) {
        await setTextSize(page, size);
        const [a, b] = [(await field.boundingBox())!, (await more.boundingBox())!];
        expect(Math.abs(a.height - b.height), `${size} px`).toBeLessThan(1);
        if (b.x > a.x + a.width) expect(Math.abs(a.y - b.y), `${size} px`).toBeLessThan(1);
      }
    });

    test("72.7 the page with totals: bar, heads of the charts and of the key figures", async ({
      page,
    }) => {
      await gotoSales(page);
      await expectEven(page, main(page), "the page");
    });

    test("72.8 the dialogs: settings, filter with a list and without, export", async ({ page }) => {
      await gotoSales(page);
      await page
        .getByTestId("sales-groups")
        .getByRole("button", { name: "Table Settings" })
        .click();
      await expect(dialog(page)).toBeVisible();
      for (const tab of await dialog(page).getByRole("tab").all()) {
        await tab.click();
        await expectEven(page, dialog(page), `settings, ${await tab.innerText()}`);
      }
      await page.keyboard.press("Escape");
      await page.getByTestId("sales-export").getByRole("button").click();
      await expect(dialog(page).locator(".as-export-dialog-grid")).toBeVisible();
      await expectEven(page, dialog(page), "export");

      await gotoTable(page, "products");
      const category = await addFilterPill(page, "Category");
      await category.locator(".as-filter-field-f4").click();
      await expect(dialog(page).locator("tbody tr td").first()).toBeVisible();
      await dialog(page).locator(".as-filter-value-help-filters-toggle").click();
      await expectEven(page, dialog(page), "filter with a list");
      await dialog(page)
        .getByRole("tab", { name: /^Conditions/u })
        .click();
      await expectEven(page, dialog(page), "conditions");
      await page.keyboard.press("Escape");
    });
  });
}

test("72.9 the dialog with the rows of a group has its height before they are there", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const dialog = page.locator(".as-group-rows-dialog-content");
  const heights = async (query: string, name: string, font?: string) => {
    await gotoSales(page, query);
    if (font) await page.addStyleTag({ content: `body { font-family: ${font} !important }` });
    await rowsIn(page, "Dialog");
    let answer = () => {};
    const held = new Promise<void>((resolve) => (answer = resolve));
    await page.route("**/sales/pages*", async (route) => {
      await held;
      await route.continue();
    });
    await group(page, name).click();
    await expect(dialog.locator("thead th").first()).toBeVisible();
    const before = (await dialog.boundingBox())!;
    answer();
    await expect(dialog.locator("tbody tr.as-window-data-row").first()).toBeVisible();
    const after = (await dialog.boundingBox())!;
    const rows = await dialog.locator("tbody tr.as-window-data-row").count();
    const last = await dialog.locator("tbody tr.as-window-data-row").last().boundingBox();
    await page.unroute("**/sales/pages*");
    expect([after.y, after.height], name).toEqual([
      expect.closeTo(before.y, 0),
      expect.closeTo(before.height, 0),
    ]);
    // Its top stays, and all rows of a small group are seen.
    expect(after.y).toBeCloseTo(80, 0);
    return { height: after.height, rows, end: after.y + after.height - (last!.y + last!.height) };
  };
  const few = await heights("?$group=country&$totals=count(*)&id<=12", "DE");
  // Whatever the font of the page is.
  for (const font of ["Georgia, serif", "monospace"]) {
    await heights("?$group=country&$totals=count(*)&id<=12", "DE", font);
  }
  expect(few.end).toBeLessThan(30);
  const many = await heights("?$group=country&$totals=count(*)", "DE");
  expect(many.height).toBeCloseTo(640, 0);
  expect(few.height).toBeLessThan(many.height);
  // Without the number of rows nobody is asked for it.
  const unknown = await heights("?$group=country&$totals=sum(revenue)&id<=12", "DE");
  expect(unknown.height).toBeCloseTo(640, 0);

  // An error has the room for its button, also where there is one row.
  await gotoSales(page, "?$group=country&$totals=count(*)&id<=12");
  await rowsIn(page, "Dialog");
  await page.route("**/sales/pages*", (route) => route.fulfill({ status: 404, body: "{}" }));
  await group(page, "CH").click();
  const again = dialog.getByRole("button", { name: "Retry" });
  await expect(again).toBeVisible();
  const [box, button] = [(await dialog.boundingBox())!, (await again.boundingBox())!];
  expect(button.y + button.height).toBeLessThan(box.y + box.height);
});

test("72.10 all numbers have the font of the page, and another one by one variable", async ({
  page,
}) => {
  const fontOf = (part: Locator) => part.first().evaluate((el) => getComputedStyle(el).fontFamily);
  const everywhere = async (check: (font: string, part: string) => void) => {
    await gotoSales(page);
    await setNumberFont();
    const parts = [
      ".as-kpi-amount-text",
      ".as-chart-ticks",
      ".as-chart-bar-amount",
      ".as-analytical-table td.as-cell-number",
      "tfoot.as-analytical-table-total td.as-cell-number",
    ];
    for (const part of parts) check(await fontOf(page.locator(part)), part);
    await gotoTable(page, "products");
    await setNumberFont();
    check(await fontOf((await numberColumn(page, "price")).cell), "a cell");
    await page.goto("/forms-demo/adornments");
    await setNumberFont();
    for (const part of [".as-decimal-integer", ".as-number-input"]) {
      check(await fontOf(page.locator(part)), part);
    }
  };
  let isOwn = false;
  const setNumberFont = async () => {
    if (isOwn) await page.addStyleTag({ content: ":root { --as-digits-font: Georgia, serif }" });
  };
  await gotoSales(page);
  const ofPage = await fontOf(page.locator("body"));
  await everywhere((font, part) => expect([part, font]).toEqual([part, ofPage]));
  isOwn = true;
  await everywhere((font, part) => expect([part, font]).toEqual([part, "Georgia, serif"]));
});
