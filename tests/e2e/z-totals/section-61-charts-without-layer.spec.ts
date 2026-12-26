// Section 61: the charts of the page "Sales" on a page of another app, which has the finished
// `all.css` behind a reset, as our docs say, and no `layer-*` around them. The demos have one everywhere. The same file for Vue and
// React.

import { resolve } from "node:path";
import { type Page, expect, test } from "../fixtures";
import { chartOf, gotoSales, kind, point, settled } from "./sales-page";

test.use({ timezoneId: "UTC", locale: "en-US" });

const PACKAGES = resolve(import.meta.dirname, "../../../packages");
const CSS_FILES = [
  "vue-demo/node_modules/@unocss/reset/tailwind.css",
  "ui-styles/dist/css/all.css",
].map((file) => resolve(PACKAGES, file));
const PAGES = {
  light: { className: "", background: "rgb(250, 249, 245)", color: "rgb(20, 30, 40)" },
  dark: { className: "dark", background: "rgb(20, 24, 33)", color: "rgb(230, 235, 240)" },
};

/** What the charts say of themselves there. */
async function drawnOn(
  page: Page,
  html: string,
  { className, background, color }: typeof PAGES.light,
  around = "",
) {
  const other = await page.context().newPage();
  await other.setContent(
    `<html class="${className}"><body style="margin:0;background:${background};color:${color}">` +
      `<main class="${around}" style="display:grid;gap:2em;width:36em">${html}</main></body></html>`,
  );
  for (const path of CSS_FILES) await other.addStyleTag({ path });
  // Not in the middle of a transition from no styles at all.
  await other.addStyleTag({ content: "* { transition: none !important }" });
  const drawn = await other.evaluate(() => {
    const context = document
      .createElement("canvas")
      .getContext("2d", { willReadFrequently: true })!;
    /** Red, green, blue and alpha of a colour in any notation; nothing for `none`. */
    const rgba = (color: string) => {
      if (color === "none" || !CSS.supports("color", color)) return [0, 0, 0, 0];
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      return [...context.getImageData(0, 0, 1, 1).data];
    };
    const page = rgba(getComputedStyle(document.body).backgroundColor);
    /** So far from the page that it is seen, also when the page shines through. */
    const isSeen = (color: string) => {
      const [r, g, b, alpha] = rgba(color);
      const far = Math.hypot(r! - page[0]!, g! - page[1]!, b! - page[2]!);
      return (far * alpha!) / 255 > 100;
    };
    const isLikePage = (color: string) => {
      const [r, g, b, alpha] = rgba(color);
      return alpha === 255 && Math.hypot(r! - page[0]!, g! - page[1]!, b! - page[2]!) < 40;
    };
    const all = (selector: string, says: (style: CSSStyleDeclaration) => boolean) => {
      const found = [...document.querySelectorAll(selector)];
      return found.length > 0 && found.every((el) => says(getComputedStyle(el)));
    };
    /** How often a way round the ring leaves one slice and has no other yet. */
    const gapsOf = (svg: SVGSVGElement) => {
      const slices = [...svg.querySelectorAll<SVGPathElement>(".as-chart-slice")];
      const steps = 7200;
      const isFilled = Array.from({ length: steps }, (_, i) => {
        const angle = (i / steps) * 2 * Math.PI;
        const at = new DOMPoint(50 + 45 * Math.sin(angle), 50 - 45 * Math.cos(angle));
        return slices.some((slice) => slice.isPointInFill(at));
      });
      const gaps = isFilled.filter((is, i) => !is && isFilled[(i + steps - 1) % steps]).length;
      return { slices: slices.length, gaps };
    };
    const box = (style: CSSStyleDeclaration) => style.boxShadow.replace(/ 0px.*$/u, "");
    return {
      cards: all(".as-card", (style) => {
        const isFramed = style.borderTopWidth === "1px" && style.borderTopStyle === "solid";
        return isFramed && parseFloat(style.paddingLeft) > 8 && isLikePage(style.backgroundColor);
      }),
      noCards: all(".as-card", (style) => {
        const isPlain = style.borderTopWidth === "0px" && style.paddingLeft === "0px";
        return isPlain && rgba(style.backgroundColor)[3] === 0;
      }),
      grid: all(".as-chart-tick-line", (style) => {
        return style.borderTopWidth === "1px" && style.borderTopStyle === "solid";
      }),
      trend: all(".as-chart-trend-line", (style) => isSeen(style.stroke)),
      trendKey: all(".as-chart-trend-key", (style) => isSeen(style.borderTopColor)),
      trendEdge: all(".as-chart-trend-edge", (style) => isLikePage(style.stroke)),
      line: all(".as-chart-line", (style) => isSeen(style.stroke)),
      points: all(".as-chart-dot", (style) => isSeen(style.backgroundColor)),
      rings: all(".as-chart-dot", (style) => isLikePage(box(style))),
      bars: all(".as-chart-fill", (style) => isSeen(style.backgroundColor)),
      slices: all(".as-chart-slice", (style) => isSeen(style.fill)),
      swatches: all(".as-chart-swatch", (style) => isSeen(style.backgroundColor)),
      gaps: [...document.querySelectorAll<SVGSVGElement>(".as-chart-slices")].map(gapsOf),
    };
  });
  await other.close();
  return drawn;
}

for (const mode of ["light", "dark"] as const) {
  test(`61.1 all five types are drawn without a layer around them: ${mode}`, async ({ page }) => {
    await gotoSales(page);
    const [month, country] = [chartOf(page, "month"), chartOf(page, "country")];
    const html = async () => {
      await settled(page);
      return (
        (await month.evaluate((el) => el.outerHTML)) +
        (await country.evaluate((el) => el.outerHTML))
      );
    };

    await page.getByRole("button", { name: "Trend" }).click();
    await expect(month.locator(".as-chart-trend")).toBeVisible();
    const columns = await drawnOn(page, await html(), PAGES[mode]);
    expect(columns).toMatchObject({
      cards: true,
      grid: true,
      trend: true,
      trendKey: true,
      trendEdge: true,
      bars: true,
    });

    // An app with cards of its own.
    expect(await drawnOn(page, await html(), PAGES[mode], "as-no-card")).toMatchObject({
      noCards: true,
      grid: true,
      bars: true,
    });

    await kind(page, "month", "Line").click();
    await kind(page, "country", "Donut").click();
    await expect(country.locator(".as-chart-slice")).toHaveCount(4);
    const line = { grid: true, trend: true, trendKey: true, line: true, points: true, rings: true };
    const ring = { slices: true, swatches: true, gaps: [{ slices: 4, gaps: 4 }] };
    expect(await drawnOn(page, await html(), PAGES[mode])).toMatchObject({ ...line, ...ring });

    await kind(page, "country", "Pie").click();
    await expect(country.locator(".as-chart-hole")).toHaveCount(0);
    // The other points become pale, in a colour mixed with that of the page.
    await point(month, "March 2026").click();
    await expect(month.locator(".as-chart-line[data-pale]")).toHaveCount(1);
    const slices = await country.locator(".as-chart-slice").count();
    const pale = await drawnOn(page, await html(), PAGES[mode]);
    expect(pale).toMatchObject({ ...line, ...ring, gaps: [{ slices, gaps: slices }] });
  });
}
