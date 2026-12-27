import type { Locator, Page } from "@playwright/test";

/** The size of the text of a usual app. The demos have 13 px. */
export async function setTextSize(page: Page, px: number): Promise<void> {
  await page.addStyleTag({ content: `body { font-size: ${px}px !important }` });
}

/**
 * What does not fit, as lines to read: a text without a width, a text that is cut without "…" or of
 * which "…" leaves nothing, a text past the edge of the screen, and a page that scrolls sideways.
 * With an open dialog or popup only what is in it, and the page itself. What scrolls is in reach.
 */
export function misfits(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const found: string[] = [];
    // `innerWidth` of a phone grows with what sticks out.
    const screenWidth = document.documentElement.clientWidth;
    const wide = document.documentElement.scrollWidth - screenWidth;
    if (wide > 0) found.push(`the page scrolls ${wide} px sideways`);

    const over = [
      ...document.querySelectorAll<HTMLElement>(
        "dialog[open], [role=dialog], [role=alertdialog], [role=menu], [data-radix-popper-content-wrapper], [data-reka-popper-content-wrapper]",
      ),
    ].filter((el) => el.checkVisibility());
    for (const root of over.length > 0 ? over : [document.querySelector("main") ?? document.body]) {
      const texts = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      while (texts.nextNode()) {
        const why = misfit(texts.currentNode as Text);
        if (why) found.push(why);
      }
    }
    return [...new Set(found)];

    function misfit(node: Text): string | undefined {
      const text = node.data.trim();
      const el = node.parentElement!;
      if (!text || el.closest("script, style, option, .sr-only, .as-sr-only, .as-stepper-word"))
        return undefined;
      if (!el.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
        return undefined;
      const name = `"${text.slice(0, 40)}" (${el.className || el.tagName})`;
      const range = document.createRange();
      range.selectNodeContents(node);
      const { left, right, top, bottom } = range.getBoundingClientRect();
      const em = parseFloat(getComputedStyle(el).fontSize);

      for (let box: Element | null = el; box && box !== document.body; box = box.parentElement) {
        const style = getComputedStyle(box);
        if (style.display === "contents" || style.display === "inline") continue;
        const rect = box.getBoundingClientRect();
        if (box === el && rect.width < 1) return `${name} has no width`;
        const isCutAtSide = left < rect.left - 1 || right > rect.right + 1;
        if (style.overflowX === "auto" || style.overflowX === "scroll") return undefined;
        if (style.overflowX !== "visible" && isCutAtSide) {
          if (style.textOverflow !== "ellipsis") return `${name} is cut by ${box.className}`;
          return rect.width < 2 * em ? `${name} is nothing but "…"` : undefined;
        }
        // A line may be higher than its box, its letters are not.
        const isCutBelow = top < rect.top - em / 2 || bottom > rect.bottom + em / 2;
        if (style.overflowY === "auto" || style.overflowY === "scroll") return undefined;
        if (style.overflowY !== "visible" && isCutBelow && style.webkitLineClamp === "none") {
          return `${name} is cut below by ${box.className}`;
        }
        if (style.position === "fixed") break;
      }
      if (left < -1 || right > screenWidth + 1) return `${name} is past the edge of the screen`;
      return undefined;
    }
  });
}

/** The labels in the header and the cells of the first rows that their column cuts, with or without "…". */
export function cutTexts(table: Locator, rows = 12): Promise<string[]> {
  return table.evaluate((el, count) => {
    const cells = [...el.querySelectorAll("tbody tr")]
      .slice(0, count)
      .flatMap((r) => [...r.children]);
    return [...el.querySelectorAll("thead .as-th-label"), ...cells]
      .filter((box) => box.scrollWidth > box.clientWidth)
      .map((box) => box.textContent!.trim());
  }, rows);
}

/** Puts a text into the cell of a column in the first row. */
export function writeCell(table: Locator, column: string, text: string): Promise<void> {
  return table.evaluate(
    (el, [path, value]) => {
      const { cellIndex } = el.querySelector<HTMLTableCellElement>(
        `th[data-column-path="${path}"]`,
      )!;
      let node: Node = el.querySelector("tbody tr")!.children[cellIndex]!;
      while (node.firstChild) node = node.firstChild;
      node.textContent = value!;
    },
    [column, text],
  );
}
