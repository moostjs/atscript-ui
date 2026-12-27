// The marks of all pictures. They are not drawn into the page: the part of the page lies on a sheet with a
// margin, and the numbers stand in it, in one line on each side. A thin line leads to what a number means.
// The legend of the docs has the same circles (`.vitepress/theme/picture.css`).

/** Half of a circle, the room for a line beside it, and the edge of the sheet. */
const SIZES = { wide: { r: 11, gap: 14, edge: 8 }, phone: { r: 10, gap: 9, edge: 3 } };
/** A line ends this far from its element. */
const AWAY = 3;
/** Around an area. */
const AROUND = 4;
/** The shadow of a dialog. */
export const SHADOW = 14;

/** The room at each side: for a line of numbers, or a small one. */
export function marginsOf(marks, form) {
  const { r, gap, edge } = SIZES[form];
  const isNumbered = (name) =>
    marks.some((mark) => mark.from === name && mark.distance === undefined && !mark.inside);
  const side = (name, free) => (isNumbered(name) ? edge + 2 * r + gap : free);
  const free = form === "wide" ? 20 : 8;
  return {
    left: side("left", free),
    right: side("right", free),
    top: side("top", 16),
    bottom: side("bottom", 16),
    numbered: isNumbered("left") || isNumbered("right"),
  };
}

/**
 * Where numbers and lines go, in px of the sheet. `box`: the part of the page on it, `marks` with `rect`, both
 * already there. `covered`: texts and icons, `frames`: buttons and inputs. Ends with an error when a number
 * or a line would lie on one of them.
 */
export function layOut({ marks, box, covered, frames, form }) {
  const { r, gap } = SIZES[form];
  const placed = marks.map((mark, index) => {
    const { from, distance, inside, area, bracket, arrow, shift = 0, away = AWAY } = mark;
    const isAcross = from === "left" || from === "right";
    const sign = from === "left" || from === "top" ? -1 : 1;
    const rect = area ? grown(mark.rect, AROUND) : mark.rect;
    const [start, size, middle] = isAcross
      ? ["x", "width", rect.y + rect.height / 2]
      : ["y", "height", rect.x + rect.width / 2];
    const edge = (of) => of[start] + (sign < 0 ? 0 : of[size]);
    const end = edge(rect) + sign * (area ? 0 : bracket ? away + 5 : away);
    const center = inside
      ? edge(inside) - sign * (gap + r)
      : distance === undefined
        ? edge(box) + sign * (gap + r)
        : edge(rect) + sign * (distance + r);
    const point = (along) =>
      isAcross ? { x: along, y: middle + shift } : { x: middle + shift, y: along };
    return {
      number: index + 1,
      ...point(center),
      r,
      line: [point(center - sign * r), point(end)],
      arrow: arrow && { isAcross, sign },
      frame: area && rect,
      bracket: bracket && bracketOf(rect, end, isAcross, sign),
    };
  });
  for (const one of placed) check(one, placed, covered, frames);
  return placed;
}

/** Four points: a line along the element, with two short ends that point to it. */
function bracketOf({ x, y, width, height }, at, isAcross, sign) {
  const back = at - sign * 4;
  const [from, to] = isAcross ? [y + 3, y + height - 3] : [x + 3, x + width - 3];
  const points = [
    [back, from],
    [at, from],
    [at, to],
    [back, to],
  ];
  return points.map(([a, b]) => (isAcross ? { x: a, y: b } : { x: b, y: a }));
}

function check(one, placed, covered, frames) {
  const others = placed.filter((two) => two !== one);
  const on = covered.find(({ rect }) => distanceTo(rect, one) < one.r + 1);
  if (on) throw new Error(`number ${one.number} covers ${on.what}: give it another place`);
  if (frames.some((rect) => distanceTo(rect, one) < one.r + 1 && !holds(rect, one)))
    throw new Error(`number ${one.number} lies on the edge of a button or an input`);
  const close = others.find((two) => Math.hypot(two.x - one.x, two.y - one.y) < 2 * one.r + 2);
  if (close) throw new Error(`numbers ${one.number} and ${close.number} are too close`);
  const lines = [one.line, ...(one.frame ? edgesOf(one.frame) : [])];
  if (one.bracket) lines.push(one.bracket.slice(1, 3));
  for (const [a, b] of lines) {
    const strip = {
      x: Math.min(a.x, b.x) - 1.5,
      y: Math.min(a.y, b.y) - 1.5,
      width: Math.abs(a.x - b.x) + 3,
      height: Math.abs(a.y - b.y) + 3,
    };
    const text = covered.find(({ rect }) => overlap(rect, strip));
    if (text) throw new Error(`the line of number ${one.number} crosses ${text.what}`);
    const circle = others.find((two) => distanceTo(strip, two) < two.r);
    if (circle) throw new Error(`the line of number ${one.number} crosses number ${circle.number}`);
  }
}

const grown = ({ x, y, width, height }, by) => ({
  x: x - by,
  y: y - by,
  width: width + 2 * by,
  height: height + 2 * by,
});
const distanceTo = (rect, { x, y }) =>
  Math.hypot(
    x - Math.max(rect.x, Math.min(x, rect.x + rect.width)),
    y - Math.max(rect.y, Math.min(y, rect.y + rect.height)),
  );
const holds = (rect, { x, y, r }) =>
  x - r > rect.x && x + r < rect.x + rect.width && y - r > rect.y && y + r < rect.y + rect.height;
const overlap = (a, b) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
function edgesOf({ x, y, width, height }) {
  const corners = [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
  return corners.map((corner, index) => [corner, corners[(index + 1) % 4]]);
}

/** The marks as they are drawn, in the colors of the docs site. */
export function svgOf(placed, { width, height }, isDark) {
  const [color, text] = isDark ? ["#ae99fc", "#15102b"] : ["#471aec", "#fff"];
  const stroke = `fill="none" stroke="${color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"`;
  const parts = placed.map(({ number, x, y, r, line: [a, b], arrow, frame, bracket }) => {
    const path = [`M${a.x} ${a.y}L${b.x} ${b.y}`];
    if (arrow) {
      const back = arrow.sign * 5;
      path.push(
        arrow.isAcross
          ? `M${b.x + back} ${b.y - 4}L${b.x} ${b.y}L${b.x + back} ${b.y + 4}`
          : `M${b.x - 4} ${b.y + back}L${b.x} ${b.y}L${b.x + 4} ${b.y + back}`,
      );
    }
    if (bracket) path.push(`M${bracket.map(({ x, y }) => `${x} ${y}`).join("L")}`);
    const around = frame
      ? `<rect x="${frame.x}" y="${frame.y}" width="${frame.width}" height="${frame.height}" rx="7" ${stroke}/>`
      : "";
    return (
      `<path d="${path.join("")}" ${stroke}/>${around}<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>` +
      `<text x="${x}" y="${y}" dy=".36em" text-anchor="middle" fill="${text}" font-family="Inter" ` +
      `font-weight="600" font-size="13">${number}</text>`
    );
  });
  return `<svg width="${width}" height="${height}" style="position:absolute;inset:0">${parts.join("")}</svg>`;
}

/**
 * Runs in the page. Hides what is not a part of the picture, and gives back where the texts, icons, buttons and
 * inputs are that one can see.
 */
export function readPage(targets) {
  document.body.style.visibility = "hidden";
  for (const target of targets) target.style.visibility = "visible";
  const isSeen = (x, y, own) => {
    const on = document.elementFromPoint(x, y);
    return on && own.contains(on);
  };
  const covered = [];
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent.trim();
    if (!text) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    // In pieces: of a text behind a dialog one part can be seen.
    for (const { x, y, width, height } of range.getClientRects())
      for (let at = x; width > 1 && at < x + width; at += 12) {
        const part = Math.min(12, x + width - at);
        if (isSeen(at + part / 2, y + height / 2, node.parentElement))
          covered.push({
            what: `"${text.slice(0, 40)}"`,
            rect: { x: at, y: y + 3, width: part, height: height - 6 },
          });
      }
  }
  for (const icon of document.querySelectorAll("svg, [class*='i-as-']")) {
    const { x, y, width, height } = icon.getBoundingClientRect();
    if (width > 1 && isSeen(x + width / 2, y + height / 2, icon.parentElement))
      covered.push({
        what: "an icon",
        rect: { x: x + 1, y: y + 1, width: width - 2, height: height - 2 },
      });
  }
  const frames = [];
  for (const each of document.querySelectorAll("button, input, select, textarea")) {
    const { x, y, width, height } = each.getBoundingClientRect();
    if (width <= 1 || !isSeen(x + width / 2, y + height / 2, each)) continue;
    if (parseFloat(getComputedStyle(each).borderTopWidth) > 0) frames.push({ x, y, width, height });
    if (each.value && !each.matches("button, [type=checkbox], [type=radio]"))
      covered.push({
        what: `"${each.value}"`,
        rect: { x: x + 8, y: y + 8, width: 7 * each.value.length, height: 14 },
      });
  }
  return { covered, frames };
}
