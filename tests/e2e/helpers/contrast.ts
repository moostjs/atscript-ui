import type { Locator } from "@playwright/test";

/**
 * The contrast (WCAG 2) of an element's text with what is painted behind it.
 * Counts half transparent colors, and the `opacity` of the element and of all around it.
 */
export async function textContrast(locator: Locator): Promise<number> {
  return locator.evaluate((element) => {
    type Color = [r: number, g: number, b: number, a: number];
    const context = document.createElement("canvas").getContext("2d", {
      willReadFrequently: true,
    })!;
    const read = (css: string): Color => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = css;
      context.fillRect(0, 0, 1, 1);
      const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
      return [r!, g!, b!, a! / 255];
    };
    const over = (top: Color, below: Color, opacity = 1): Color => {
      const a = top[3] * opacity;
      const mix = (i: 0 | 1 | 2) => top[i] * a + below[i] * (1 - a);
      return [mix(0), mix(1), mix(2), 1];
    };
    const luminance = (color: Color) => {
      const [r, g, b] = [color[0], color[1], color[2]].map((value) => {
        const c = value / 255;
        return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    };

    const around: Element[] = [];
    for (let at: Element | null = element; at; at = at.parentElement) around.unshift(at);
    let behind: Color = [255, 255, 255, 1];
    // What is painted with the text, and without it, from the outside to the inside.
    const groups: { below: Color; opacity: number }[] = [];
    for (const at of around) {
      const style = getComputedStyle(at);
      groups.push({ below: behind, opacity: Number(style.opacity) });
      behind = over(read(style.backgroundColor), behind);
    }
    let text = over(read(getComputedStyle(element).color), behind);
    for (const { below, opacity } of groups.toReversed()) {
      text = over(text, below, opacity);
      behind = over(behind, below, opacity);
    }
    const [light, dark] = [luminance(text), luminance(behind)].toSorted((a, b) => b - a);
    return (light! + 0.05) / (dark! + 0.05);
  });
}
