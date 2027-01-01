// Section 56: a tap on an option of a list does what a click does. Playwright's WebKit makes no
// click from a tap whose `pointerdown` was cancelled, Chromium and an iPhone do: run it with
// `E2E_BROWSER=webkit` as well. And what else only Safari's engine shows (56.7).

import { expect, test, type Locator, type Page } from "../fixtures";
import { APP } from "../global-setup";
import {
  addFilterPill,
  configActivePanel,
  configListLabels,
  configListRow,
  gotoTable,
  MOBILE_VIEWPORT,
  openConfigDialog,
  pasteText,
  pillByLabel,
} from "../helpers";
import { settled } from "../z-totals/sales-page";

test.use({ hasTouch: true, viewport: MOBILE_VIEWPORT });

const isSelected = (option: Locator, selected: boolean) =>
  expect(option).toHaveAttribute("aria-selected", String(selected));

/**
 * The popup is on the screen, not only in the page: nobody taps beside it before. `touchscreen.tap`
 * does not wait for that, and Reka and Radix listen from a timer on that starts with the popup.
 */
const painted = (popup: Locator) =>
  popup.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(() => done()))),
  );

test("56.1 the settings: a tap checks a column, and moves it by its buttons", async ({ page }) => {
  await gotoTable(page, "users");
  const dialog = await openConfigDialog(page, "columns");
  const labels = () => configListLabels(dialog).allTextContents();
  const [first, second, third, ...rest] = await labels();
  const row = configListRow(dialog, second!);
  await isSelected(row, true);
  await row.tap();
  await isSelected(row, false);
  await row.tap();
  await isSelected(row, true);

  const move = (title: string) => row.getByTitle(title, { exact: true }).tap();
  await move("Move up");
  await expect.poll(labels).toEqual([second, first, third, ...rest]);
  await move("Move down");
  await expect.poll(labels).toEqual([first, second, third, ...rest]);
  // The buttons are in the row: they do not check it.
  await isSelected(row, true);
  await expect(configActivePanel(dialog)).toBeVisible();
});

// WHY: WebKit gives the click of a finger to the nearest element with a click handler. That was the
// grip, which kept it from the row.
for (const tab of ["columns", "filters", "sorters"] as const) {
  test(`56.8 ${tab}: a tap on the tick box itself ticks the row`, async ({ page }) => {
    await gotoTable(page, "users");
    const dialog = await openConfigDialog(page, tab);
    const row = configListRow(dialog, "Email");
    const was = (await row.getAttribute("aria-selected")) === "true";
    const box = row.locator(".as-orderable-list-checkbox");
    await box.tap();
    await isSelected(row, !was);
    await box.tap();
    await isSelected(row, was);
  });
}

test("56.9 the grip: a drag moves the row and ticks nothing, a click ticks as in the rest of the row", async ({
  page,
}) => {
  await gotoTable(page, "users");
  const dialog = await openConfigDialog(page, "columns");
  const labels = () => configListLabels(dialog).allTextContents();
  const ticks = () =>
    configActivePanel(dialog)
      .getByRole("option")
      .evaluateAll(
        (all) => all.filter((row) => row.getAttribute("aria-selected") === "true").length,
      );
  const [first, second, third, ...rest] = await labels();
  const before = await ticks();
  const middle = async (part: Locator) => {
    const { x, y, width, height } = (await part.boundingBox())!;
    return [x + width / 2, y + height / 2] as const;
  };
  const gripOf = (label: string) => configListRow(dialog, label).locator(".as-orderable-list-grip");

  await page.mouse.move(...(await middle(gripOf(first!))));
  await page.mouse.down();
  const [x, y] = await middle(configListRow(dialog, second!));
  await page.mouse.move(x, y + 8, { steps: 8 });
  await page.mouse.up();
  await expect.poll(labels).toEqual([second, first, third, ...rest]);
  expect(await ticks()).toBe(before);

  // A drag that is taken back leaves nothing behind that keeps the next click.
  await page.mouse.move(...(await middle(gripOf(first!))));
  await page.mouse.down();
  await page.mouse.move(x, y + 60, { steps: 8 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  expect([await labels(), await ticks()]).toEqual([[second, first, third, ...rest], before]);
  await isSelected(configListRow(dialog, third!), true);
  await page.mouse.click(...(await middle(gripOf(third!))));
  await isSelected(configListRow(dialog, third!), false);
});

test("56.2 a multi-select: taps pick, the list stays open and the input focused", async ({
  page,
}) => {
  await page.goto("/forms-demo/array-showcase");
  await page.waitForLoadState("networkidle");
  const field = page.locator(".as-multi-select-field", {
    has: page.locator(".as-field-label", { hasText: /^Frameworks$/ }),
  });
  const input = field.getByRole("combobox");
  const option = (name: string) => page.getByRole("option", { name, exact: true });
  await input.tap();
  await option("react").tap();
  await option("vue").tap();
  await expect(field.locator(".as-multi-select-chip")).toHaveCount(2);
  await expect(option("vue")).toBeVisible();
  await expect(input).toBeFocused();
  await page.locator(".as-field-label", { hasText: /^Frameworks$/ }).tap();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("listbox")).toHaveCount(0);
});

test("56.3 a reference: a tap picks and closes the list", async ({ page }) => {
  await page.goto("/forms-demo/value-help");
  await page.waitForLoadState("networkidle");
  const field = page.getByTestId("value-help-form").locator(".as-default-field", {
    has: page.locator(".as-field-label", { hasText: /^Value$/ }),
  });
  const items = page.locator(".as-ref-item");
  await field.locator(".as-ref-input").tap();
  await items.filter({ hasText: "Small" }).tap();
  await expect(page.getByTestId("value-help-preview")).toContainText('"value": "S"');
  await expect(items).toHaveCount(0);
  // The list of Vue does not leave the focus in the input.
  if (APP === "react") await expect(field.locator(".as-ref-input")).toBeFocused();
});

test("56.4 a filter: a tap picks a value, and a tap outside closes the list", async ({ page }) => {
  await gotoTable(page, "users");
  const pill = await addFilterPill(page, "Status");
  const input = pill.locator(".as-filter-field-search");
  const list = page.locator(".as-filter-field-dropdown");
  await input.tap();
  await list.getByRole("option").first().tap();
  await expect(pill.locator(".as-filter-field-chip")).toHaveCount(1);
  await expect(list).toBeVisible();
  await expect(input).toBeFocused();
  await page.touchscreen.tap(5, 5);
  await expect(list).toHaveCount(0);
});

// WHY: there the input was 0 px wide without the focus, and beside the chips of a date no press did
// anything.
for (const [name, hasList] of [
  ["Sold at", false],
  ["Country", true],
] as const) {
  test(`56.10 ${name}, full of chips: a press beside them goes to the input, a drag of them does not`, async ({
    page,
  }) => {
    await page.goto(
      "/sales-fold/2?country{DE,FR,NL,CH,GB,US}&soldAt{year,month,week,today}&$snapshot",
    );
    await page.locator(".as-filters-fold").tap();
    const field = pillByLabel(page, name);
    const input = field.locator(".as-filter-field-search");
    const list = page.locator(".as-filter-field-dropdown");
    const chips = field.locator(".as-filter-field-chip");
    const row = field.locator(".as-filter-field-chips");
    await expect(chips).toHaveCount(hasList ? 6 : 4);
    const boxOf = async (part: Locator) => (await part.boundingBox())!;
    const isUnused = async () => {
      await expect(list).toHaveCount(0);
      await expect(input).not.toBeFocused();
    };
    const isUsed = async () => {
      await expect(input).toBeFocused();
      await expect(list).toHaveCount(hasList ? 1 : 0);
      if (hasList) await page.keyboard.press("Escape");
      await input.blur();
      await isUnused();
    };

    const place = await boxOf(input);
    expect(place.width).toBeGreaterThan(10);
    const y = place.y + place.height / 2;
    await page.touchscreen.tap(place.x + place.width / 2, y);
    await isUsed();
    // Between two chips.
    await row.evaluate((el) => (el.scrollLeft = 0));
    const [first, second] = [await boxOf(chips.nth(0)), await boxOf(chips.nth(1))];
    await page.mouse.click((first.x + first.width + second.x) / 2, y);
    await isUsed();

    await row.evaluate((el) => (el.scrollLeft = 0));
    await page.mouse.move(second.x + 5, y);
    await page.mouse.down();
    await page.mouse.move(second.x - 35, y, { steps: 5 });
    await page.mouse.up();
    expect(await row.evaluate((el) => el.scrollLeft)).toBeGreaterThan(30);
    await isUnused();

    await row.evaluate((el) => (el.scrollLeft = 0));
    await chips
      .first()
      .getByRole("button", { name: /^Remove/u })
      .tap();
    await expect(chips).toHaveCount(hasList ? 5 : 3);
    await isUnused();
  });
}

/** Presses the last pixels of `button`, which is at its place until the release. */
async function pressEdge(page: Page, button: Locator) {
  const before = (await button.boundingBox())!;
  await page.mouse.move(before.x + before.width - 2, before.y + before.height / 2);
  await page.mouse.down();
  await painted(button);
  expect(await button.boundingBox()).toEqual(before);
  await page.mouse.up();
}

// WHY: the press gave the chip the focus, the input beside it grew, and the button was not under the
// pointer any more as it was released.
test("56.11 a press on a button of a chip moves nothing before its click, in a narrow field too", async ({
  page,
}) => {
  const narrow = (width: string) =>
    page.addStyleTag({ content: `.as-filter-field-box { width: ${width}; min-width: 0 }` });
  const list = page.locator(".as-filter-field-dropdown");

  for (const [name, filter] of [
    ["Sold at", "soldAt>='2026-10-01'"],
    ["Country", "country{DE,FR}"],
  ] as const) {
    await page.goto(`/sales?${filter}&$snapshot`);
    await narrow("15em");
    const field = pillByLabel(page, name);
    const input = field.locator(".as-filter-field-search");
    const chips = field.locator(".as-filter-field-chip");
    await expect(chips.first()).toBeVisible();
    const count = await chips.count();
    await pressEdge(page, chips.first().getByRole("button", { name: /^Remove/u }));
    await expect(chips).toHaveCount(count - 1);
    await expect(input).not.toBeFocused();
    await expect(list).toHaveCount(0);
  }

  // What has the focus keeps it.
  const country = pillByLabel(page, "Country");
  await country.locator(".as-filter-field-search").click();
  await page.keyboard.press("Escape");
  await pressEdge(page, country.getByRole("button", { name: "Remove FR" }));
  await expect(country.locator(".as-filter-field-chip")).toHaveCount(0);
  await expect(country.locator(".as-filter-field-search")).toBeFocused();

  // The chip of many values opens the list of them, and has the focus back after that.
  await gotoTable(page, "products");
  await narrow("11em");
  const sku = await addFilterPill(page, "SKU");
  await pasteText(
    sku.locator(".as-filter-field-search"),
    Array.from({ length: 30 }, (_, i) => `SKU-${i}`).join("\n"),
  );
  const many = sku.getByRole("button", { name: "30 values", exact: true });
  await sku.locator(".as-filter-field-search").blur();
  await pressEdge(page, many);
  await expect(page.locator(".as-filter-dialog-content")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".as-filter-dialog-content")).toHaveCount(0);
  await expect(many).toBeFocused();
});

for (const width of [1440, 768, 390]) {
  test(`56.12 ${width} px: a press on the × of the second chip removes it; the focus changes the size of no field`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/sales?country{DE,FR}&soldAt{year,month}&$snapshot");
    const fields = page.locator(".as-filter-field");
    await expect(page.locator(".as-filter-field-chip")).toHaveCount(4);
    const sizes = () =>
      fields.evaluateAll((all) =>
        all.map((el) => {
          const { x, y, width: wide, height } = el.getBoundingClientRect();
          return [x, y, wide, height];
        }),
      );
    const before = await sizes();
    for (const input of await page.locator(".as-filter-field-search").all()) {
      await input.focus();
      expect.soft(await sizes()).toEqual(before);
      await input.blur();
    }
    for (const name of ["Sold at", "Country"]) {
      const chips = pillByLabel(page, name).locator(".as-filter-field-chip");
      await pressEdge(page, chips.nth(1).getByRole("button", { name: /^Remove/u }));
      await expect(chips).toHaveCount(1);
    }
  });
}

// WHY: the browser gives the click of a finger to the closest button, and the tap between two chips
// removed the first.
test.describe("a finger", () => {
  test.use({ isMobile: true });
  for (const [name, hasList] of [
    ["Sold at", false],
    ["Country", true],
  ] as const) {
    test(`56.13 ${name}: a tap near the × of a chip removes nothing and goes to the input, one on it removes`, async ({
      page,
    }) => {
      await page.goto("/sales?country{DE,FR}&soldAt{year,month}&$snapshot");
      const field = pillByLabel(page, name);
      const input = field.locator(".as-filter-field-search");
      const list = page.locator(".as-filter-field-dropdown");
      const chips = field.locator(".as-filter-field-chip");
      const remove = chips.first().getByRole("button", { name: /^Remove/u });
      await expect(chips).toHaveCount(2);
      const chip = (await chips.first().boundingBox())!;
      const last = (await chips.last().boundingBox())!;
      const x = (await remove.boundingBox())!;
      const [center, line] = [x.x + x.width / 2, x.y + x.height / 2];
      for (const [left, top] of [
        // Between the chips, behind the last, above and below the ×.
        [chip.x + chip.width + 2, line],
        [last.x + last.width + 2, line],
        [center, chip.y - 3],
        [center, chip.y + chip.height + 3],
      ] as const) {
        await page.touchscreen.tap(left, top);
        await expect(input).toBeFocused();
        await expect(list).toHaveCount(hasList ? 1 : 0);
        await expect(chips).toHaveCount(2);
        if (hasList) await page.keyboard.press("Escape");
        await input.blur();
        await expect(list).toHaveCount(0);
      }
      // The end of the chip is the ×.
      await page.touchscreen.tap(chip.x + chip.width - 1.5, line);
      await expect(chips).toHaveCount(1);
      await remove.tap();
      await expect(chips).toHaveCount(0);
      await expect(input).not.toBeFocused();
    });
  }
});

// WHY: the wheel scrolled the chips only, also where they had nothing (more) to scroll.
test("56.14 a mouse wheel over the chips scrolls them as far as they go, then the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 420 });
  await page.goto("/sales?country{DE,FR,NL,CH,GB,US}&soldAt=month&$snapshot");
  await page.addStyleTag({ content: ".as-filter-field-box { width: 16em; min-width: 0 }" });
  await settled(page);
  const rowOf = (name: string) => pillByLabel(page, name).locator(".as-filter-field-chips");
  const sizes = (row: Locator) =>
    row.evaluate((el) => {
      let parent = el.parentElement!;
      while (getComputedStyle(parent).overflowY !== "auto") parent = parent.parentElement!;
      return { row: el.scrollLeft, end: el.scrollWidth - el.clientWidth, page: parent.scrollTop };
    });
  const pointAt = async (row: Locator) => {
    const { x, y, width, height } = (await row.boundingBox())!;
    await page.mouse.move(x + width / 2, y + height / 2);
  };
  const country = rowOf("Country");
  await country.evaluate((el) => (el.scrollLeft = 0));
  await pointAt(country);
  const { end } = await sizes(country);
  expect(end).toBeGreaterThan(60);
  await page.mouse.wheel(0, 30);
  await expect.poll(() => sizes(country)).toEqual({ row: 30, end, page: 0 });
  await page.mouse.wheel(0, 1000);
  await expect.poll(async () => (await sizes(country)).row).toBeGreaterThan(end - 2);
  expect((await sizes(country)).page).toBe(0);
  await page.mouse.wheel(0, 30);
  await expect.poll(async () => (await sizes(country)).page).toBe(30);

  // From the very end, as after a new value: one step stays there.
  const top = await country.evaluate((el) => {
    el.scrollLeft = el.scrollWidth;
    return el.scrollLeft;
  });
  expect(top).toBeGreaterThan(end - 1);
  await page.mouse.move(5, 5);
  await pointAt(country);
  await page.mouse.wheel(0, 20);
  await expect.poll(async () => (await sizes(country)).row).toBe(end - 1);
  await page.mouse.wheel(0, 20);
  await expect.poll(async () => (await sizes(country)).page).toBe(50);
  await page.mouse.move(5, 5);
  await pointAt(country);
  await page.mouse.wheel(0, -50);
  await expect.poll(async () => (await sizes(country)).row).toBeLessThan(end - 49);
  expect((await sizes(country)).page).toBe(50);

  // Nothing to scroll at all.
  const sold = rowOf("Sold at");
  await pointAt(sold);
  await page.mouse.wheel(0, -50);
  await expect.poll(() => sizes(sold)).toEqual({ row: 0, end: 0, page: 0 });
});

test("56.4b a tap on the empty page closes a menu, that of a header, a panel and a dialog", async ({
  page,
}) => {
  // Wide enough for a dialog with the page beside it.
  await page.setViewportSize({ width: 820, height: 1100 });
  await page.goto("/sales?$group=country,channel");
  const table = page.getByTestId("sales-groups");
  await expect(table.locator("tfoot")).toBeVisible();
  const closes = async (popup: Locator) => {
    await expect(popup).toBeVisible();
    await painted(popup);
    await page.touchscreen.tap(300, 5);
    await expect(popup).toHaveCount(0);
  };
  await table.locator(".as-grouping-chip-btn").first().tap();
  await closes(page.locator(".as-grouping-menu"));
  await table.locator("thead .as-th-btn-number").first().tap();
  await closes(page.locator(".as-grouping-menu"));
  await table.getByRole("button", { name: /^Totals/u }).tap();
  await closes(page.locator(".as-grouping-panel"));
  await page.getByTitle("Groups", { exact: true }).tap();
  await closes(page.getByRole("dialog"));
  await gotoTable(page, "users");
  await page.locator("thead .as-th-btn").first().tap();
  await closes(page.locator(".as-column-menu-content"));
});

for (const path of ["orders-selection", "orders-window"]) {
  test(`56.5 a row of /${path} that cannot be selected: a tap on its checkbox shows why`, async ({
    page,
  }) => {
    await gotoTable(page, path, { apiPath: "orders" });
    const cell = page.locator("tr[data-selectable=false] .as-td-select").first();
    const checkbox = cell.getByRole("checkbox");
    const shown = () =>
      cell.evaluate((td) => {
        const { content, height } = getComputedStyle(td, "::after");
        return content === "none" ? "" : `${content} ${parseFloat(height) > 10}`;
      });
    await checkbox.scrollIntoViewIfNeeded();
    expect(await shown()).toBe("");
    // `force`: Playwright waits for one with `aria-disabled` to be enabled.
    await checkbox.tap({ force: true });
    const reason = await cell.getAttribute("data-reason");
    await expect.poll(shown).toBe(`"${reason}" true`);
    await expect(checkbox).toHaveAttribute("aria-checked", "false");
    await page
      .locator("tr:not([data-selectable=false]) > .as-td-select [role=checkbox]")
      .first()
      .tap();
    await expect.poll(shown).toBe("");
  });
}

test("56.6 a tap on a column and on a bar of a chart filters, a second one takes it back", async ({
  page,
}) => {
  await page.goto("/sales?$snapshot");
  for (const [chart, name] of [
    ["sales-chart-month", /^March 2026:/u],
    ["sales-chart-country", /^FR:/u],
  ] as const) {
    const point = page.getByTestId(chart).getByRole("option", { name });
    await point.tap();
    await isSelected(point, true);
    await expect(page.locator("[aria-busy=true], .as-chart-busy")).toHaveCount(0);
    await point.tap();
    await isSelected(point, false);
  }
});

for (const viewport of [MOBILE_VIEWPORT, { width: 1280, height: 900 }]) {
  test.describe(`${viewport.width} px`, () => {
    test.use({ viewport });

    // WebKit rounds the height of a header another way once there are rows: the box of the dialog
    // got another height while it was measured, which the page reports as an error.
    test("56.7 the dialog with the rows of a group has its size at once, for few rows and many", async ({
      page,
    }) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      const dialog = page.locator(".as-group-rows-dialog-content");
      const openAndClose = async (open: Locator, name: string) => {
        await open.tap();
        await expect(dialog.locator("tbody tr.as-window-data-row").first()).toBeVisible();
        await painted(dialog);
        expect(errors, name).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(dialog).toHaveCount(0);
      };
      await page.goto("/sales?$group=country,channel&$totals=count(*)&id<=120&$snapshot");
      await page
        .getByRole("group", { name: "Rows of a group" })
        .getByRole("button", { name: "Dialog", exact: true })
        .tap();
      const groups = page.getByTestId("sales-groups").locator("tbody");
      const closed = groups.locator("button[aria-expanded=false]");
      await expect(closed.first()).toBeVisible();
      await settled(page);
      while ((await closed.count()) > 0) {
        const left = await closed.count();
        await closed.first().tap();
        await expect(closed).toHaveCount(left - 1);
      }
      const leaves = groups.locator("button.as-analytical-table-group-label:not([aria-expanded])");
      await settled(page);
      await expect(leaves.nth(5)).toBeAttached();
      const counts = await leaves.evaluateAll((all) =>
        all.map((el) => el.closest("tr")!.querySelector("td")!.textContent!.trim()),
      );
      for (const [index, count] of counts.entries()) {
        await openAndClose(leaves.nth(index), `${count} rows`);
      }
    });
  });
}
