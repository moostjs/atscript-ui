// Section 73: the filter bar as one line (`<AsFilters fold>`, here `/sales-fold`): it says what
// filters the table, opens and folds by its button, and nothing below it moves by itself.
// Read-only. The same file for Vue and React.

import { type Page, expect, test } from "../fixtures";
import {
  addFilterPill,
  applyPickerItem,
  misfits,
  MOBILE_VIEWPORT,
  openPresetPicker,
  pasteText,
  pillByLabel,
  setTextSize,
  textContrast,
  unevenControls,
} from "../helpers";
import { chartOf, point, settled, startSales } from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const PHONE = { viewport: MOBILE_VIEWPORT, hasTouch: true, isMobile: true };
/** Without what is hidden, and with one space where the browser shows one. */
const AS_READ = { useInnerText: true };
const line = (page: Page) => page.locator(".as-filters-fold");
const fields = (page: Page) => page.getByTestId("sales-filters").locator(".as-filter-field");
/** Opens the page with these filters, and without the year it starts with. */
const start = (page: Page, filters = "") => startSales(page, `?${filters}$snapshot`, "sales-fold");
/** What the charts and the table cut at 320 px is not asked here. */
const misfitsOfBar = async (page: Page) =>
  (await misfits(page)).filter((one) => /as-filter|sideways/u.test(one));
/** The values in the fields: which part of the text is seen, and which part of the field its name has. */
const valuesOf = (page: Page) =>
  page.locator(".as-filters-fields .as-filter-field-chip-text").evaluateAll((all) =>
    all.map((el) => {
      const field = el.closest(".as-filter-field")!;
      const name = field.querySelector(".as-filter-field-label")!;
      return {
        text: el.textContent,
        seen: el.clientWidth / el.scrollWidth,
        name: name.getBoundingClientRect().width / field.getBoundingClientRect().width,
      };
    }),
  );
const topOf = async (page: Page, id: string) => (await page.getByTestId(id).boundingBox())!.y;

test.describe("on a phone", () => {
  test.use(PHONE);

  test("73.1 it starts as one line, and a filter from a chart changes the line alone", async ({
    page,
  }) => {
    for (const size of [13, 20]) {
      await start(page);
      await setTextSize(page, size);
      await expect(line(page)).toHaveText(/^\s*No filters\s*$/u, AS_READ);
      await expect(line(page)).toHaveAttribute("aria-expanded", "false");
      for (const field of await fields(page).all()) await expect(field).toBeHidden();
      const box = await line(page).boundingBox();
      const top = await topOf(page, "sales-kpis");

      const chart = chartOf(page, "country");
      await point(chart, "DE").dispatchEvent("click");
      await expect(line(page)).toHaveText(/1 filter · Country DE/u, AS_READ);
      await settled(page);
      expect(await line(page).boundingBox()).toEqual(box);
      expect(await topOf(page, "sales-kpis")).toBe(top);
      await point(chart, "DE").dispatchEvent("click");
      await expect(line(page)).toHaveText(/^\s*No filters\s*$/u, AS_READ);
      expect(await topOf(page, "sales-kpis")).toBe(top);
    }
  });

  test("73.2 long names end with …, at 320 px and with large text too; the name has them all", async ({
    page,
  }) => {
    await start(page, "country=DE&channel=web&revenue>100&soldAt=year&");
    const one = (await line(page).boundingBox())!.height;
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 720 });
      for (const size of [13, 16, 20]) {
        await setTextSize(page, size);
        const { height } = (await line(page).boundingBox())!;
        expect(height / size, `${width} px, text ${size} px`).toBeCloseTo(one / 13, 1);
        expect(await misfitsOfBar(page), `${width} px, text ${size} px`).toEqual([]);
        await line(page).click();
        expect(await misfitsOfBar(page), `open, ${width} px, text ${size} px`).toEqual([]);
        await line(page).click();
      }
    }
    await expect(line(page)).toHaveAccessibleName(/^4 filters: .*Country DE.*Revenue >100/u);
  });

  test("73.3 what was typed and pasted is there again", async ({ page }) => {
    await start(page);
    await line(page).click();
    const country = pillByLabel(page, "Country").locator(".as-filter-field-search");
    await country.fill("zz");
    const revenue = (await addFilterPill(page, "Revenue")).locator(".as-filter-field-search");
    await pasteText(revenue, "1\n2\n");
    const note = page.getByTestId("sales-filters").getByText("2 values added");
    await expect(note).toBeVisible();
    await line(page).click();
    await expect(note).toBeHidden();
    await expect(line(page)).toHaveText(/1 filter · Revenue 1, 2/u, AS_READ);
    await line(page).click();
    await expect(note).toBeVisible();
    await expect(country).toHaveValue("zz");
  });

  test('73.9 open, each field and "More filters" is as wide as the button, at 320 px and with large text too', async ({
    page,
  }) => {
    await startSales(page, "?country=DE&soldAt=year&revenue>100&$snapshot", "sales-fold/2");
    await line(page).click();
    const more = page.getByRole("button", { name: "More filters" });
    await expect(more).toContainText("More filters");
    await expect(more.locator(".as-filters-overflow-badge")).toHaveText("1");
    // A long name leaves room for the value.
    await page
      .locator(".as-filter-field-label")
      .filter({ hasText: "Country" })
      .evaluate((el) => (el.textContent = "Country the goods were sent to"));
    // Each computer has other fonts: not in all of them a value fits whole at 320 px with large text.
    for (const font of ["", "Verdana, sans-serif", "Georgia, serif", "monospace"]) {
      await page.evaluate((one) => (document.body.style.fontFamily = one), font);
      for (const width of [320, 390]) {
        await page.setViewportSize({ width, height: 720 });
        for (const size of [13, 20]) {
          await setTextSize(page, size);
          const at = `${font || "own font"}, ${width} px, text ${size} px`;
          const { x, width: wide, height } = (await line(page).boundingBox())!;
          for (const part of [...(await fields(page).all()), more]) {
            const box = (await part.boundingBox())!;
            expect([box.x, box.width, box.height], at).toEqual([x, wide, height]);
          }
          expect(await misfitsOfBar(page), at).toEqual([]);
          // Of "This year" the most is there, and the name has given way before.
          for (const { text, seen, name } of await valuesOf(page)) {
            expect(seen, `${text}, ${at}`).toBeGreaterThan(0.75);
            if (seen < 1) expect(name, `${text}, ${at}`).toBeLessThan(0.21);
          }
        }
      }
    }
    await page.evaluate(() => (document.body.style.fontFamily = ""));
    // A press on the name goes to the input, which then has room to type.
    const country = fields(page).filter({ hasText: "Country" });
    await country.locator(".as-filter-field-label").click();
    const input = country.locator(".as-filter-field-search");
    await expect(input).toBeFocused();
    expect((await input.boundingBox())!.width).toBeGreaterThan(20);
    await page.keyboard.press("Escape");
    await more.click();
    await expect(page.locator(".as-filters-overflow .as-filter-field").first()).toBeVisible();
    expect(await misfitsOfBar(page)).toEqual([]);
    await page.keyboard.press("Escape");
    // On a wide screen they are as without `fold`.
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(more).not.toHaveText(/More filters/u, { useInnerText: true });
    expect((await fields(page).first().boundingBox())!.width).toBeLessThan(500);
  });

  // WHY: of many values the last ones are cut anyway, so the name is not cut for them.
  test("73.10 beside four values the names stay whole at 390 px", async ({ page }) => {
    await startSales(
      page,
      "?country{DE,FR,NL,CH}&soldAt{year,month,week,today}&$snapshot",
      "sales-fold/2",
    );
    await line(page).click();
    const names = page.locator(".as-filters-fields .as-filter-field-label");
    await expect(names).toHaveText(["Sold at", "Country"]);
    for (const field of await fields(page).all()) {
      await expect(field.locator(".as-filter-field-chip")).toHaveCount(4);
    }
    for (const size of [13, 16]) {
      await setTextSize(page, size);
      for (const name of await names.all()) {
        const missing = await name.evaluate((el) => el.scrollWidth - el.clientWidth);
        expect(missing, `${await name.innerText()}, text ${size} px`).toBeLessThanOrEqual(0);
      }
    }
  });

  test("73.4 turned to a wide screen it is open, turned back folded", async ({ page }) => {
    await start(page);
    await page.setViewportSize({ width: 844, height: 390 });
    await expect(fields(page).first()).toBeVisible();
    await expect(line(page)).toHaveAttribute("aria-expanded", "true");
    await page.setViewportSize(MOBILE_VIEWPORT);
    await expect(fields(page).first()).toBeHidden();
  });

  test("73.5 a saved view changes the line, and does not open the bar", async ({ page }) => {
    await start(page, "country=DE&");
    await expect(line(page)).toHaveText(/Country DE/u, AS_READ);
    await openPresetPicker(page);
    await page.keyboard.press("Escape");
    await applyPickerItem(page, "Standard");
    await expect(line(page)).not.toHaveText(/Country DE/u, AS_READ);
    await expect(line(page)).toHaveAttribute("aria-expanded", "false");
  });
});

test("73.6 on a wide screen it is open, in the row of the fields; Enter and Space fold it", async ({
  page,
}) => {
  await start(page, "country=DE&");
  const rowHeight = async () => (await page.getByTestId("sales-filters").boundingBox())!.height;
  await expect(line(page)).toHaveAttribute("aria-expanded", "true");
  await expect(line(page)).toHaveAccessibleName("1 filter");
  await expect(line(page)).not.toHaveText(/Country/u, AS_READ);
  expect((await fields(page).first().boundingBox())!.y).toBe((await line(page).boundingBox())!.y);
  expect(await unevenControls(page.getByTestId("sales-filters"))).toEqual([]);
  const high = await rowHeight();
  const place = (await line(page).boundingBox())!;

  await line(page).focus();
  await page.keyboard.press("Enter");
  await expect(line(page)).toHaveAttribute("aria-expanded", "false");
  await expect(line(page)).toBeFocused();
  await expect(line(page)).toHaveAccessibleName("1 filter: Country DE");
  const folded = (await line(page).boundingBox())!;
  expect([folded.x, folded.y, folded.height]).toEqual([place.x, place.y, place.height]);
  expect(await rowHeight()).toBeLessThanOrEqual(high);
  // Past the hidden fields.
  await page.keyboard.press("Tab");
  expect(
    await page.evaluate(() => !!document.activeElement!.closest("[data-testid=sales-filters]")),
  ).toBe(false);
  await line(page).focus();
  await page.keyboard.press("Space");
  await expect(line(page)).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(fields(page).first().locator(":focus")).toHaveCount(1);
});

test("73.7 the line can be read in the dark, and has a ring in the focus", async ({
  page,
  browserName,
}) => {
  // Safari on a Mac goes to buttons with Alt alone.
  const tab = browserName === "webkit" && process.platform === "darwin" ? "Alt+Tab" : "Tab";
  await page.emulateMedia({ colorScheme: "dark" });
  await start(page, "country=DE&");
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await line(page).click();
  expect(await textContrast(page.locator(".as-filters-fold-words"))).toBeGreaterThan(4.5);
  await page.mouse.move(0, 0);
  await line(page).focus();
  await page.keyboard.press(`Shift+${tab}`);
  await page.keyboard.press(tab);
  await expect(line(page)).toBeFocused();
  expect(await line(page).evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe("none");
});

for (const [name, viewport, display] of [
  ["a phone", MOBILE_VIEWPORT, "none"],
  ["a wide screen", { width: 1280, height: 800 }, "contents"],
] as const) {
  test(`73.8 before the script runs the styles fold it by the width: ${name}`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await start(page, "country=DE&");
    const box = page.locator(".as-filters-fields");
    // As the HTML of a server has it.
    for (const part of [box, line(page)]) {
      await part.evaluate((el) => el.setAttribute("data-fold", "auto"));
    }
    await expect(box).toHaveCSS("display", display);
    await expect(page.locator(".as-filters-fold-words")).toBeVisible({
      visible: display === "none",
    });
  });
}
