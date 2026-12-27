import type { Locator } from "@playwright/test";

/**
 * Controls of one row that do not stand at one height, as lines to read: two boxes with an edge or a
 * colour of their own, beside each other in a flex row or a grid, of which one is higher or stands
 * lower than the other. A field with a message below it, buttons in one frame or a chip with its ×
 * are one box.
 */
export function unevenControls(root: Locator): Promise<string[]> {
  return root.evaluate((scope) => {
    /** These have several controls in one frame. */
    const FRAMES =
      ".as-filter-field, .as-sorter-segment, .as-segment, .as-export-dialog-segment, .as-page-toolbar-island, .as-grouping-chip, .as-residual-filter, .as-chosen-list-item, .as-orderable-list-item";
    const CONTROLS = `${FRAMES}, button, select, [role=combobox], input:not([type=checkbox], [type=radio], [type=hidden])`;
    const seen = (el: Element) =>
      el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    const isBox = (el: Element) => {
      if (el.matches(FRAMES)) return true;
      const { borderTopWidth, backgroundColor } = getComputedStyle(el);
      return parseFloat(borderTopWidth) > 0 || !/^rgba\(.*, 0\)$|transparent/.test(backgroundColor);
    };
    const boxes = [...scope.querySelectorAll(CONTROLS)].filter(
      (el) =>
        seen(el) &&
        isBox(el) &&
        !el.closest("table, .as-kpis-tiles, .as-chart-body") &&
        !el.parentElement!.closest(FRAMES),
    );
    const name = (el: Element) =>
      `${el.className.toString().split(" ")[0] || el.tagName.toLowerCase()} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 20)}"`;
    const rowOf = (a: Element, b: Element) => {
      let row = a.parentElement!;
      while (!row.contains(b)) row = row.parentElement!;
      while (getComputedStyle(row).display === "contents") row = row.parentElement!;
      return row;
    };
    const found: string[] = [];
    for (const [i, a] of boxes.entries()) {
      const one = a.getBoundingClientRect();
      for (const b of boxes.slice(i + 1)) {
        if (a.contains(b)) continue;
        const other = b.getBoundingClientRect();
        const shared = Math.min(one.bottom, other.bottom) - Math.max(one.top, other.top);
        if (shared < Math.min(one.height, other.height) / 2) continue;
        const row = rowOf(a, b);
        const { display, flexDirection } = getComputedStyle(row);
        if (!/flex|grid/.test(display) || flexDirection === "column") continue;
        const higher = one.height - other.height;
        const lower = one.top - other.top;
        if (Math.abs(higher) < 1 && Math.abs(lower) < 1) continue;
        found.push(
          `${name(a)} ${one.height.toFixed(1)} at ${one.top.toFixed(1)}, ${name(b)} ${other.height.toFixed(1)} at ${other.top.toFixed(1)} in ${row.className || row.tagName}`,
        );
      }
    }
    return found;
  });
}
