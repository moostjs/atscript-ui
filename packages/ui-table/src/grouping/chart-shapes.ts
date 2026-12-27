import { getNumberFormat, splitDecimalString, toMainUnit } from "@atscript/ui";
import { chartScale } from "./chart-scale";

// The shapes of a line, of its trend and of a ring, in percent of the drawing: they fit an SVG with
// `viewBox="0 0 100 100"` as they are. `y` counts from the top, as there.

/** What the shapes read of a point of a chart. */
export interface ChartShapePoint {
  key: string;
  size: number | null;
  /** The smaller end of its bar and the length, counted from below. */
  start: number;
  share: number;
  /** The rows without a period: no step of time leads to them. */
  isEmptyGroup?: boolean;
  /** The same for a value that is no period, where the others are. */
  isNoPeriod?: boolean;
}

export interface ChartNode {
  /** The key of the point. */
  key: string;
  /** The middle of its column. */
  x: number;
  y: number;
}

export interface ChartLine {
  /** All pieces with two points or more, for one `<path>`; empty for none. */
  path: string;
  /** Each from one gap to the next; a point between two gaps is a piece of its own. */
  pieces: ChartNode[][];
  /** Every point with a value. `isSingle`: no line shows it. */
  dots: (ChartNode & { isSingle: boolean })[];
  /** So few that all dots can be seen; else those that are shown, chosen or single. */
  hasAllDots: boolean;
}

const MAX_DOTS = 24;

const round = (value: number): number => Math.round(value * 1e4) / 1e4 + 0;
const xOf = (index: number, count: number): number => round(((index + 0.5) / count) * 100);
/** Where the value of a point is, from below: the end of its bar that is not at zero. */
const placeOf = ({ size, start, share }: ChartShapePoint): number =>
  size! < 0 ? start : start + share;

const isOutOfTime = ({ isEmptyGroup, isNoPeriod }: ChartShapePoint): boolean =>
  !!isEmptyGroup || !!isNoPeriod;

/** A line from point to point. One without a value is a gap. */
export function chartLine(points: readonly ChartShapePoint[]): ChartLine {
  const pieces: ChartNode[][] = [];
  let piece: ChartNode[] | undefined;
  for (const [index, point] of points.entries()) {
    if (point.size === null || isOutOfTime(point)) piece = undefined;
    if (point.size === null) continue;
    if (!piece) pieces.push((piece = []));
    piece.push({
      key: point.key,
      x: xOf(index, points.length),
      y: round(100 - placeOf(point)),
    });
  }
  return {
    path: pieces
      .filter((nodes) => nodes.length > 1)
      .map((nodes) => `M${nodes.map(({ x, y }) => `${x} ${y}`).join("L")}`)
      .join(""),
    pieces,
    dots: pieces.flatMap((nodes) =>
      nodes.map((node) => ({ ...node, isSingle: nodes.length === 1 })),
    ),
    hasAllDots: points.length <= MAX_DOTS,
  };
}

// ── The small line of a key figure ───────────────────────────

export interface SparkLine {
  /** From value to value; one between two gaps is a point. */
  path: string;
  /** What is between the line and zero. */
  area: string;
  /** Where each value is, `null` for one that is missing. */
  places: ({ x: number; y: number } | null)[];
}

/** Room for the dot at the end and for the strength of the line. */
const SPARK_X = 1;
const SPARK_TOP = 8;

/**
 * A line without an axis, over the whole width and down to zero, so that its height says something.
 * `undefined` for less than two values.
 */
export function sparkLine(values: readonly (number | null)[]): SparkLine | undefined {
  if (values.filter((value) => value !== null).length < 2) return undefined;
  const { placeOf, zero } = chartScale(values, { isExact: true });
  const yOf = (place: number) => round(100 - (place * (100 - SPARK_TOP)) / 100);
  const step = (100 - 2 * SPARK_X) / (values.length - 1);
  const places = values.map((value, i) =>
    value === null ? null : { x: round(SPARK_X + i * step), y: yOf(placeOf(value)) },
  );
  const pieces: { x: number; y: number }[][] = [];
  for (const [i, place] of places.entries()) {
    if (!place) continue;
    if (i > 0 && places[i - 1]) pieces.at(-1)!.push(place);
    else pieces.push([place]);
  }
  const ground = yOf(zero);
  let path = "";
  let area = "";
  for (const piece of pieces) {
    const [first, last] = [piece[0]!, piece.at(-1)!];
    const line = piece.map(({ x, y }) => `${x} ${y}`).join("L");
    path += `M${line}${piece.length > 1 ? "" : `L${line}`}`;
    area += `M${first.x} ${ground}L${line}L${last.x} ${ground}Z`;
  }
  return { path, area, places };
}

// ── The trend ────────────────────────────────────────────────

export interface ChartTrendLine {
  /** The ends, cut where the line leaves the drawing. */
  from: { x: number; y: number };
  to: { x: number; y: number };
  /** The change from one point to the next. */
  perStep: number;
}

/**
 * The straight line nearest to the values (least squares), each point one step after the other, from
 * the first to the last one. `isLeftOut`: it does not count, though the line goes over it. `undefined`
 * for less than three points that count.
 */
export function chartTrend<T extends ChartShapePoint>(
  points: readonly T[],
  isLeftOut: (point: T) => boolean = () => false,
): ChartTrendLine | undefined {
  const steps = points.filter((point) => !isOutOfTime(point));
  const counted = steps.map((point) => (isLeftOut(point) || point.size === null ? null : point));
  const sizes = leastSquares(counted.map((point) => point && point.size));
  const places = leastSquares(counted.map((point) => point && placeOf(point)));
  if (!sizes || !places) return undefined;
  const last = steps.length - 1;
  const placeAt = (step: number) => places.start + places.perStep * step;
  const [first, end] = [placeAt(0), placeAt(last)];
  /** The step at which the line is at an edge, for an end beyond it. */
  const cut = (step: number, place: number): { x: number; y: number } => {
    const edge = Math.min(100, Math.max(0, place));
    // Equal values at the edge can be past it by a rounding error, and their line never crosses it.
    const isAtEnd = Math.abs(edge - place) < 1e-6;
    const at = isAtEnd ? step : (edge - places.start) / places.perStep;
    return { x: xOf(at, points.length), y: round(100 - edge) };
  };
  return { from: cut(0, first), to: cut(last, end), perStep: sizes.perStep };
}

function leastSquares(
  values: readonly (number | null)[],
): { start: number; perStep: number } | undefined {
  const known = [...values.entries()].filter(
    (entry): entry is [number, number] => entry[1] !== null,
  );
  if (known.length < 3) return undefined;
  // In parts of the greatest one: squares and sums of very large numbers would be infinite.
  const unit = Math.max(...known.map(([, value]) => Math.abs(value)));
  if (unit === 0) return { start: 0, perStep: 0 };
  let x = 0;
  let y = 0;
  for (const [step, value] of known) {
    x += step / known.length;
    y += value / unit / known.length;
  }
  let up = 0;
  let across = 0;
  for (const [step, value] of known) {
    up += (step - x) * (value / unit - y);
    across += (step - x) ** 2;
  }
  const perStep = up / across;
  return { start: (y - perStep * x) * unit, perStep: perStep * unit };
}

// ── The parts of a whole ─────────────────────────────────────

/** The sum of amounts; of exact texts it is exact. */
export function sumOfValues(values: readonly (number | string)[]): number | string {
  if (values.length === 0) return 0;
  if (!values.every((value) => typeof value === "string" && /^-?\d+(?:\.\d+)?$/.test(value))) {
    return values.reduce<number>((sum, value) => sum + Number(value), 0);
  }
  const parts = values.map((value) => splitDecimalString(value as string));
  const digits = Math.max(...parts.map(({ decimal }) => decimal.length));
  const sum = parts.reduce(
    (all, { sign, integer, decimal }) =>
      all + BigInt(`${sign}${integer}${decimal.padEnd(digits, "0")}`),
    0n,
  );
  return toMainUnit(`${sum}`, digits)!;
}

/** `44%`; what is little is no `0%`, and what is not all is no `100%`. */
export function partText(part: number, locale?: string): string {
  const format = getNumberFormat(locale, { style: "percent", maximumFractionDigits: 0 });
  if (part > 0 && part < 1) return `<${format.format(0.01)}`;
  // A sum of parts may miss the whole by a rounding error.
  if (part > 99 && part < 100 - 1e-9 && Math.round(part) === 100) return `>${format.format(0.99)}`;
  return format.format(part / 100);
}

export interface ChartSlice {
  /** The key of the point. */
  key: string;
  /** In degrees, clockwise from the top. */
  from: number;
  to: number;
  /** Closed, around the centre 50 50 with the radius 50. */
  path: string;
}

/**
 * The slices of a pie, or of a ring with a `hole` (its part of the radius: 0.6), in the order of the
 * points. One without a part has none. `gap`: the room between two of them, 50 being the radius.
 */
export function chartSlices(
  points: readonly { key: string; part: number | null }[],
  hole = 0,
  gap = 0,
): ChartSlice[] {
  const filled = points.filter(({ part }) => part !== null && part > 0);
  const whole = filled.reduce((sum, { part }) => sum + part!, 0);
  let before = 0;
  return filled.map(({ key, part }, i) => {
    const from = (before / whole) * 360;
    before += part!;
    // The last one closes the circle, whatever the sum has lost.
    const to = i === filled.length - 1 ? 360 : (before / whole) * 360;
    return { key, from: round(from), to: round(to), path: slicePath(from, to, hole * 50, gap / 2) };
  });
}

/** `inset`: what both edges give for the gap. They stay parallel to those of the neighbours. */
function slicePath(from: number, to: number, inner: number, inset: number): string {
  if (to - from >= 360) {
    const circle = `M${arc(0, 360, 50)}Z`;
    // Drawn the other way round, the inner circle is a hole.
    return inner > 0 ? `${circle}M${arc(360, 0, inner)}Z` : circle;
  }
  const angle = to - from;
  /** In degrees on a circle; half of a slice narrower than the gap remains. */
  const cut = (radius: number) =>
    Math.min((Math.asin(Math.min(1, inset / radius)) / Math.PI) * 180, angle / 4);
  const outer = cut(50);
  const edge = `M${arc(from + outer, to - outer, 50)}L`;
  if (inner > 0) return `${edge}${arc(to - cut(inner), from + cut(inner), inner)}Z`;
  // The edges meet before the centre. Around a narrow neighbour they would do so far beyond it.
  const tip = Math.min(inset / Math.sin((angle / 360) * Math.PI), angle > 180 ? 2 * inset : 25);
  return `${edge}${placeAt((from + to) / 2, tip)}Z`;
}

function placeAt(degrees: number, radius: number): string {
  const angle = (degrees / 180) * Math.PI;
  return `${round(50 + radius * Math.sin(angle))} ${round(50 - radius * Math.cos(angle))}`;
}

/**
 * A place on a circle and the arc from there. More than half of a circle is drawn in two arcs: one
 * alone that ends where it begins, or nearly there, would be nothing.
 */
function arc(from: number, to: number, radius: number): string {
  const at = (degrees: number) => placeAt(degrees, radius);
  const way = `A${round(radius)} ${round(radius)} 0 0 ${to > from ? 1 : 0} `;
  const middle = Math.abs(to - from) > 180 ? `${way}${at((from + to) / 2)}` : "";
  return `${at(from)}${middle}${way}${at(to)}`;
}
