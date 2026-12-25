// Section 52: the first click into a number field leaves its value selected, so the next key
// replaces it; every later click places the cursor. So do the texts an app has for it.

import { expect, test } from "../fixtures";
import {
  addFilterPill,
  awaitActionFormReady,
  clickRowMenuItem,
  gotoTable,
  openPresetPicker,
  openRowActionsMenu,
  openSaveAsPopover,
  userRowByName,
} from "../helpers";
import type { Locator, Page } from "@playwright/test";

test("52.1 the first field of an action's form, which has the focus already", async ({ page }) => {
  // No form of the demo starts with a number: the reason is one here, with a 0.
  await page.route("**/meta/form/SuspendUsersInput**", async (route) => {
    const response = await route.fetch();
    const form = await response.json();
    form.type.props.reason = {
      type: { kind: "", designType: "number", tags: [] },
      metadata: { "meta.label": "Days", "meta.default": "0" },
    };
    await route.fulfill({ response, json: form });
  });
  await gotoTable(page, "users");
  const row = await userRowByName(page.locator("table[data-as-main-table]"), "alice");
  await clickRowMenuItem(await openRowActionsMenu(page, row), "Suspend");
  const days = (await awaitActionFormReady(page)).locator("input[name=reason]");
  await expect(days).toBeFocused();
  await expect(days).toHaveValue("0");
  await clickAt(page, days, "start");
  await page.keyboard.type("5");
  await expect(days).toHaveValue("5");
});

/** Where the text of an input is: a point at its height, `part` of its width from its left. */
async function pointInText(input: Locator, part: number) {
  await input.scrollIntoViewIfNeeded();
  return input.evaluate((el: HTMLInputElement, part) => {
    const style = getComputedStyle(el);
    const context = document.createElement("canvas").getContext("2d")!;
    // `style.font` is empty where a part of the font, such as `tnum`, has no place in it.
    context.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    context.letterSpacing = style.letterSpacing;
    const width = context.measureText(el.value).width;
    const box = el.getBoundingClientRect();
    // The spin buttons are between the text and the right edge.
    const SPIN = 16;
    const left =
      style.textAlign === "right" || style.textAlign === "end"
        ? box.right - parseFloat(style.paddingRight) - width - (el.type === "number" ? SPIN : 0)
        : box.left + parseFloat(style.paddingLeft);
    // Whole pixels, as a mouse has: at a fraction of one, half way over a character, Chromium may
    // select nothing in a drag, in any input.
    const x = Math.round(left + 1 + (width - 2) * part);
    return { x, y: Math.round(box.top + box.height / 2) };
  }, part);
}

/** A click before the text's first character, or between two of its characters. */
async function clickAt(page: Page, input: Locator, at: "start" | "middle") {
  const { x, y } = await pointInText(input, at === "start" ? 0 : 0.5);
  await page.mouse.click(x, y);
}

/** A press at the start of the text, released at its middle. */
async function dragToMiddle(page: Page, input: Locator) {
  const from = await pointInText(input, 0);
  const to = await pointInText(input, 0.6);
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move(to.x, to.y, { steps: 5 });
  await page.mouse.up();
}

type Field = (typeof FIELDS)[number];

const FIELDS = [
  { name: "a number", section: "Numbers", label: "Plain", input: "input", value: "123456" },
  {
    name: "a number with a prefix",
    section: "Numbers",
    label: "Prefix text",
    input: ".as-number-input",
    value: "123456",
  },
  {
    name: "a decimal",
    section: "Decimals",
    label: "Prefix text",
    input: ".as-decimal-integer",
    value: "123456",
  },
  {
    name: "the decimals of a decimal",
    section: "Decimals",
    label: "Prefix text",
    input: ".as-decimal-decimal",
    value: "75",
  },
];

/** One of `FIELDS` on its page: its input, its text, and `reset` — its value, without the focus. */
async function openField(page: Page, { section, label, input: selector, value }: Field) {
  await page.goto("/forms-demo/adornments");
  await page.waitForLoadState("networkidle");
  const details = page
    .locator("details", { has: page.locator(`summary:has-text("${section}")`) })
    .last();
  if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await details.locator("> summary").click();
  }
  const field = details.locator(".as-default-field", {
    has: page.getByText(label, { exact: true }),
  });
  const input = field.locator(selector);
  const text = async () => (await input.inputValue()).replaceAll(",", "");
  const reset = async () => {
    if (selector === ".as-decimal-decimal") await field.locator(".as-decimal-integer").fill("8");
    await input.fill(value);
    await input.blur();
    await expect.poll(text).toBe(value);
  };
  return { field, input, text, reset };
}

for (const FIELD of FIELDS) {
  const { name, value } = FIELD;
  test(`52.2 ${name}`, async ({ page }) => {
    const { input, text, reset } = await openField(page, FIELD);
    const typed = async () => {
      await page.keyboard.type("9");
      return text();
    };

    await test.step("the focus alone", async () => {
      await reset();
      await input.focus();
      expect(await typed()).toBe("9");
    });

    await test.step("the click brings the focus", async () => {
      for (const at of ["start", "middle"] as const) {
        await reset();
        await clickAt(page, input, at);
        expect(await typed()).toBe("9");
      }
    });

    await test.step("the field has the focus", async () => {
      for (const at of ["start", "middle"] as const) {
        await reset();
        await input.focus();
        await clickAt(page, input, at);
        expect(await typed()).toBe("9");
      }
    });

    await test.step("the second click places the cursor", async () => {
      await reset();
      await input.focus();
      await clickAt(page, input, "middle");
      // Not a double click.
      await page.waitForTimeout(600);
      await clickAt(page, input, "middle");
      await page.keyboard.press("Backspace");
      expect(await text()).toHaveLength(value.length - 1);
    });

    await test.step("after a key the click places the cursor", async () => {
      for (const press of [
        () => page.keyboard.press("End"),
        () => page.keyboard.press("Shift"),
        () => page.keyboard.type(value),
      ]) {
        await reset();
        await input.focus();
        await press();
        await clickAt(page, input, "middle");
        await page.keyboard.press("Backspace");
        expect(await text()).toHaveLength(value.length - 1);
      }
    });

    await test.step("a drag keeps the part it selected", async () => {
      // The second time the input still knows the selection it had when the focus left.
      for (const visited of [false, true]) {
        await reset();
        if (visited) {
          await input.focus();
          await input.blur();
        }
        await dragToMiddle(page, input);
        await page.keyboard.press("Backspace");
        const rest = await text();
        expect(rest.length).toBeGreaterThan(0);
        expect(rest.length).toBeLessThan(value.length);
      }
    });

    await test.step("a click after a drag and a blur selects all again", async () => {
      await reset();
      await dragToMiddle(page, input);
      await input.blur();
      // Not a double click.
      await page.waitForTimeout(600);
      await clickAt(page, input, "start");
      expect(await typed()).toBe("9");
    });

    await test.step("a new focus starts again", async () => {
      await reset();
      for (let time = 0; time < 2; time++) {
        await input.focus();
        await clickAt(page, input, "middle");
        await page.waitForTimeout(600);
        await clickAt(page, input, "middle");
        await input.blur();
      }
      await input.focus();
      await clickAt(page, input, "middle");
      expect(await typed()).toBe("9");
    });
  });
}

test("52.3 from one half of a decimal into the other", async ({ page }) => {
  const { field } = await openField(page, FIELDS[2]!);
  const halves = [
    { input: field.locator(".as-decimal-integer"), value: "64" },
    { input: field.locator(".as-decimal-decimal"), value: "75" },
  ];
  for (const [from, to, key] of [
    [halves[0]!, halves[1]!, "Tab"],
    [halves[1]!, halves[0]!, "Shift+Tab"],
  ] as const) {
    for (const enter of [
      async () => {
        await page.keyboard.press(key);
        await expect(to.input).toBeFocused();
      },
      // the click itself brings the focus
      async () => {},
    ]) {
      for (const half of halves) await half.input.fill(half.value);
      await from.input.focus();
      await enter();
      await clickAt(page, to.input, "middle");
      await page.keyboard.type("9");
      await expect(to.input).toHaveValue("9");
    }
  }
});

test("52.9 the other ways a mouse brings the focus", async ({ page }) => {
  const { field, input, text, reset } = await openField(page, FIELDS[0]!);
  for (const enter of [
    () => field.locator("label").click(),
    async () => {
      const { x, y } = await pointInText(input, 0.5);
      await page.mouse.click(x, y, { button: "right" });
    },
  ]) {
    await reset();
    await enter();
    await expect(input).toBeFocused();
    await page.keyboard.type("9");
    expect(await text()).toBe("9");
  }
});

test.describe("on a phone", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 390, height: 844 } });

  for (const FIELD of FIELDS) {
    const { name, value } = FIELD;
    test(`52.4 ${name}: the first tap, then the second`, async ({ page }) => {
      const { input, text, reset } = await openField(page, FIELD);
      const tap = async () => {
        const { x, y } = await pointInText(input, 0.5);
        await page.touchscreen.tap(x, y);
        // Not a double tap.
        await page.waitForTimeout(600);
      };
      for (const focused of [false, true]) {
        await reset();
        if (focused) await input.focus();
        await tap();
        await page.keyboard.type("9");
        expect(await text()).toBe("9");

        await reset();
        if (focused) await input.focus();
        await tap();
        await tap();
        await page.keyboard.press("Backspace");
        expect(await text()).toHaveLength(value.length - 1);
      }
    });
  }
});

/** How much of the input's text is selected. */
const selected = (input: Locator) =>
  input.evaluate((el: HTMLInputElement) => {
    const { selectionStart: start, selectionEnd: end } = el;
    const length = start === null ? getSelection()!.toString().length : end! - start;
    return length === 0 ? "nothing" : length === el.value.length ? "all" : "a part";
  });

/** What a click does as it brings the focus, and in an input that has it; then the second one. */
async function expectSelectedByFirstClick(page: Page, input: Locator) {
  for (const focused of [false, true]) {
    await input.blur();
    if (focused) await input.focus();
    await clickAt(page, input, "middle");
    await expect.poll(() => selected(input)).toBe("all");
    await page.waitForTimeout(600);
    await clickAt(page, input, "middle");
    await expect.poll(() => selected(input)).toBe("nothing");
  }
}

test("52.5 a number input of the app's own component", async ({ page }) => {
  await page.goto("/forms-demo/custom-components");
  await page.waitForLoadState("networkidle");
  const input = page.locator("input.demo-stepper-input");
  await input.fill("1234");
  await expectSelectedByFirstClick(page, input);
});

test("52.6 the text of AsCopy", async ({ page }) => {
  await page.goto("/wf-demo/qr-and-copy");
  const input = page.locator(".as-copy-input");
  await expect(input).toHaveValue(/^https:/);
  await expectSelectedByFirstClick(page, input);
});

test("52.7 the name that Save as starts with", async ({ page }) => {
  await gotoTable(page, "orders");
  const popover = await openSaveAsPopover(page, await openPresetPicker(page));
  const input = popover.locator(".as-preset-picker-popover-input");
  await expect(input).toBeFocused();
  await expect(input).not.toHaveValue("");
  await expect.poll(() => selected(input)).toBe("all");
  await clickAt(page, input, "middle");
  await page.keyboard.type("Mine");
  await expect(input).toHaveValue("Mine");
});

test("52.8 the numbers of a filter's condition", async ({ page }) => {
  await gotoTable(page, "orders");
  const pill = await addFilterPill(page, "Total");
  await pill.locator(".as-filter-field-search").focus();
  await pill.locator(".as-filter-field-f4").click();
  const dialog = page.locator(".as-filter-dialog-content");
  const boxes = dialog.locator("input.as-filter-input");
  await expect(boxes).toHaveCount(1);
  const replaceAll = async (count: number) => {
    await expect(boxes).toHaveCount(count);
    for (let index = 0; index < count; index++) {
      const box = boxes.nth(index);
      await box.fill("403");
      await box.blur();
      await clickAt(page, box, "middle");
      await page.keyboard.type("405");
      await expect(box).toHaveValue("405");
      // The next click places the cursor.
      await page.waitForTimeout(600);
      await clickAt(page, box, "middle");
      await page.keyboard.press("Backspace");
      await expect(box).toHaveValue(/^\d\d$/);
    }
  };
  await replaceAll(1);
  await dialog.locator("select.as-filter-condition-select").selectOption("bw");
  await replaceAll(2);
});
