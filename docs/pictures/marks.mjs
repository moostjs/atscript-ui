// The marks of all pictures: a number in a circle, on the edge of a box around the element. The legend
// of the docs has the same circles (`.vitepress/theme/picture.css`).

/** In the colors of the docs site. */
export const STYLE = `
  :root { --mark: #471aec; --mark-text: #fff; --mark-ring: #fff }
  :root.dark { --mark: #ae99fc; --mark-text: #15102b; --mark-ring: #17171b }
  #marks { position: fixed; inset: 0; z-index: 2147483647; pointer-events: none }
  #marks i { position: absolute; border: 2px solid var(--mark); border-radius: 8px }
  .mark {
    display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%;
    background: var(--mark); color: var(--mark-text); box-shadow: 0 0 0 2px var(--mark-ring);
    font: 600 13px/1 Inter, sans-serif;
  }
  #marks .mark { position: absolute; translate: -50% -50% }
#steps { display: grid; gap: 0 }
  #steps .step { display: grid; grid-template-columns: 22px auto; gap: 12px; padding: 16px }
  #steps .step .mark { margin-top: 7px }
`;

/**
 * Runs in the page. Draws the marks, and gives back a text when one would cover something.
 * `place` is where on the box the number stands: `n`, `ne`, `e`, `se`, `s`, `sw`, `w`, `nw`, with
 * `shift` moved along that edge in px. `alone` leaves the box out, where the element has a frame already.
 * What stands around `inside`, the part that the picture is about, is painted over.
 */
export function drawMarks({ marks, clip, inside, popup }) {
  const layer = document.createElement("div");
  layer.id = "marks";
  document.body.append(layer);
  if (inside) {
    const around = document.createElement("div");
    // A popup has its shadow around it: only what stands above goes.
    around.style.cssText = popup
      ? `position:absolute;left:0;top:0;width:100%;height:${inside.y}px;background:Canvas`
      : `position:absolute;left:${inside.x}px;top:${inside.y}px;width:${inside.width}px;` +
        `height:${inside.height}px;box-shadow:0 0 0 1000px Canvas`;
    layer.append(around);
  }
  const texts = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim() || layer.contains(node)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects())
      if (rect.width > 1) texts.push({ rect, node, text: node.textContent.trim() });
  }
  // Icons too.
  for (const node of document.querySelectorAll("svg, [class*='i-as-']")) {
    const { x, y, width, height } = node.getBoundingClientRect();
    if (width > 1 && !layer.contains(node))
      texts.push({ rect: new DOMRect(x + 2, y + 2, width - 4, height - 4), node, text: "an icon" });
  }
  for (const { number, box, place = "nw", box: around, outline = 3, shift = 0, alone } of marks) {
    const x = around.x - outline;
    const y = around.y - outline;
    const width = around.width + 2 * outline;
    const height = around.height + 2 * outline;
    if (!alone) {
      const frame = document.createElement("i");
      frame.style.cssText = `left:${x}px;top:${y}px;width:${width}px;height:${height}px`;
      layer.append(frame);
    }
    const isSide = place === "e" || place === "w";
    const at = {
      x:
        x +
        (place.includes("w") ? 0 : place.includes("e") ? width : width / 2) +
        (isSide ? 0 : shift),
      y:
        y +
        (place.includes("n") ? 0 : place.includes("s") ? height : height / 2) +
        (isSide ? shift : 0),
    };
    const badge = document.createElement("b");
    badge.className = "mark";
    badge.textContent = number;
    badge.style.cssText = `left:${at.x}px;top:${at.y}px`;
    layer.append(badge);
    const reach = 11;
    if (
      at.x - reach < clip.x ||
      at.x + reach > clip.x + clip.width ||
      at.y - reach < clip.y ||
      at.y + reach > clip.y + clip.height
    )
      return `mark ${number} does not fit into the picture (${JSON.stringify(box)})`;
    const covered = texts.find(({ rect, node }) => {
      const near = {
        x: Math.max(rect.left, Math.min(at.x, rect.right)),
        y: Math.max(rect.top + 2, Math.min(at.y, rect.bottom - 2)),
      };
      if (Math.hypot(near.x - at.x, near.y - at.y) >= 11) return false;
      const on = document.elementsFromPoint(near.x, near.y).find((el) => !layer.contains(el));
      const own = node.nodeType === Node.TEXT_NODE ? node.parentElement : node;
      return on && own.contains(on);
    });
    if (covered)
      return `mark ${number} covers "${covered.text.slice(0, 40)}": give it another place`;
  }
  return undefined;
}
