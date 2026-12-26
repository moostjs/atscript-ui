// Section 44: the status of cells and rows (`cellStatus`, `rowStatus`), on the pages of the orders.

import { type Locator, type Page, expect, test } from "../fixtures";
import { columnCellIndex, gotoTable } from "../helpers";

const WORDS: Record<string, string> = {
  pending: "warning",
  processing: "info",
  shipped: "good",
  delivered: "good",
  cancelled: "error",
};

const rowsOf = (page: Page) => page.locator("table[data-as-main-table] tbody tr[id]");
const markOf = (row: Locator) =>
  row
    .locator("td")
    .first()
    .evaluate((td) => {
      const { content, borderLeftStyle, borderLeftWidth } = getComputedStyle(td, "::before");
      return content === "none" ? "none" : `${borderLeftStyle} ${parseFloat(borderLeftWidth) > 1}`;
    });

/** The smallest contrast of a text with a status, on what is painted behind it. */
const leastContrast = (page: Page) =>
  page.evaluate(() => {
    const canvas = document.createElement("canvas");
    const pen = canvas.getContext("2d", { willReadFrequently: true })!;
    function paint(colours: string[]): number {
      for (const colour of ["#fff", ...colours]) {
        pen.fillStyle = colour;
        pen.fillRect(0, 0, 1, 1);
      }
      const [r, g, b] = [...pen.getImageData(0, 0, 1, 1).data].map((value) => {
        const part = value / 255;
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    }
    const all = [...document.querySelectorAll(".as-status-badge, .as-cell-status")].map((el) => {
      const behind: string[] = [];
      for (let one: Element | null = el; one; one = one.parentElement) {
        behind.unshift(getComputedStyle(one).backgroundColor);
      }
      const [low, high] = [paint(behind), paint([...behind, getComputedStyle(el).color])].toSorted(
        (a, b) => a - b,
      );
      return (high! + 0.05) / (low! + 0.05);
    });
    return Math.min(...all);
  });

for (const path of ["orders", "orders-window"]) {
  test(`44 /${path}: cells and rows show what their values mean`, async ({ page }) => {
    await gotoTable(page, path, { apiPath: "orders" });
    const table = page.locator("table[data-as-main-table]");
    await expect(rowsOf(page).first()).toBeVisible();
    const status = await columnCellIndex(table, "status");
    const total = await columnCellIndex(table, "total");
    const seen = new Set<string>();
    for (const row of await rowsOf(page).all()) {
      const badge = row.locator("td").nth(status).locator(".as-status-badge");
      const word = (await badge.textContent())!.trim();
      seen.add(word);
      await expect(badge).toHaveAttribute("data-as-status", WORDS[word]!);
      const isCancelled = word === "cancelled";
      if (isCancelled) await expect(row).toHaveAttribute("data-as-status", "error");
      else await expect(row).not.toHaveAttribute("data-as-status");
      expect(await markOf(row)).toBe(isCancelled ? "solid true" : "none");

      const amount = row.locator("td").nth(total);
      const isLarge = Number((await amount.textContent())!.replace(/[^\d.]/g, "")) >= 150;
      await expect(amount.getByRole("img", { name: "Large order" })).toHaveCount(isLarge ? 1 : 0);
    }
    expect([...seen].toSorted()).toEqual(Object.keys(WORDS).toSorted());
  });
}

test("44 the icon of each status has a shape of its own, and texts have contrast", async ({
  page,
}) => {
  await gotoTable(page, "orders");
  await expect(rowsOf(page).first()).toBeVisible();
  const icons = await page.locator(".as-status-badge").evaluateAll((badges) =>
    badges.map((badge) => {
      const icon = badge.querySelector(".as-status-icon")!;
      return [
        badge.getAttribute("data-as-status"),
        getComputedStyle(icon).maskImage,
        icon.getBoundingClientRect().width > 8,
      ] as const;
    }),
  );
  const shapes = new Map(icons.map(([status, shape]) => [status, shape]));
  expect(new Set(shapes.values()).size).toBe(4);
  expect([...shapes.values()].every((shape) => shape.startsWith("url("))).toBe(true);
  expect(icons.every(([, , isSeen]) => isSeen)).toBe(true);

  for (const theme of ["light", "dark"]) {
    await page.evaluate((name) => {
      document.documentElement.classList.toggle("dark", name === "dark");
    }, theme);
    await page.waitForTimeout(300);
    expect(await leastContrast(page), theme).toBeGreaterThanOrEqual(4.5);
  }
});

test("44 with forced colours a badge has a border, and a row keeps its mark", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" });
  await gotoTable(page, "orders");
  await expect(rowsOf(page).first()).toBeVisible();
  const badge = page.locator(".as-status-badge").first();
  expect(await badge.evaluate((el) => getComputedStyle(el).borderTopWidth)).not.toBe("0px");
  expect(await markOf(page.locator("tr[data-as-status=error]").first())).toBe("solid true");
});
