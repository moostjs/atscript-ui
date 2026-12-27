// Diagrams of who does what in which order. In the Markdown they are a block of text that reads well
// without the drawing:
//
//   ```sequence
//   User | Form | Server
//   Form: 1. copies the data
//   Form -> Server: the changes
//   ~ hours or days
//   ```
//
// The first line names the lanes. Then a line is a note in a lane, an arrow between two, or a pause. "1." gives it a
// number for the list below. The site draws them as SVG with real text, once for a wide place and once for a phone.

interface Event {
  from?: number;
  to?: number;
  text: string;
  mark?: string;
}

const LINE = 18;
/** Room above the text of an arrow, and between its text and the arrow. */
const GAP = { above: 16, below: 7 };
/** Half of the circle of a number. */
const R = 10;

function parse(source: string): { lanes: string[]; events: Event[] } {
  const [first = "", ...rest] = source.trim().split("\n");
  const lanes = first.split("|").map((lane) => lane.trim());
  const at = (name: string) => {
    const lane = lanes.indexOf(name.trim());
    if (lane < 0) throw new Error(`sequence: no lane "${name.trim()}", only ${lanes.join(", ")}`);
    return lane;
  };
  const events = rest
    .filter((line) => line.trim())
    .map((line): Event => {
      if (line.startsWith("~")) return { text: line.slice(1).trim() };
      const [, who = "", whole = ""] = /^([^:]+):\s*(.*)$/.exec(line) ?? [];
      const [, mark, text = ""] = /^(?:(\d)\.\s+)?(.*)$/.exec(whole)!;
      const [from = "", to] = who.split("->");
      return { from: at(from), to: to === undefined ? undefined : at(to), text, mark };
    });
  return { lanes, events };
}

/** Its lines, by the usual width of the letters: nobody can measure them while the site is built. */
function wrapped(text: string, width: number, size: number): string[] {
  const most = Math.max(6, Math.floor(width / (size * 0.53)));
  const tooLong = text.split(" ").find((word) => word.length > most + 1);
  if (tooLong) throw new Error(`sequence: "${tooLong}" is too long for a phone, use shorter words`);
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const line = lines.at(-1);
    if (line !== undefined && line.length + word.length < most)
      lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

const escaped = (text: string) =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");

function draw({ lanes, events }: ReturnType<typeof parse>, width: number, name: string): string {
  const isNarrow = name === "narrow";
  const size = isNarrow ? 12 : 13;
  const lane = width / lanes.length;
  const center = (index: number) => Math.round(lane * (index + 0.5));
  const parts: string[] = [];
  const texts = (lines: string[], x: number, y: number, kind = "") =>
    lines
      .map(
        (line, index) =>
          `<text class="sequence-text ${kind}" x="${x}" y="${y + index * LINE}" font-size="${size}">${escaped(line)}</text>`,
      )
      .join("");
  const circle = (mark: string, x: number, y: number) =>
    `<circle class="sequence-mark" cx="${x}" cy="${y}" r="${R}"/>` +
    `<text class="sequence-number" x="${x}" y="${y}" dy=".36em">${mark}</text>`;

  let y = 48;
  for (const { from, to, text, mark } of events) {
    if (from === undefined) {
      y += 14;
      parts.push(
        `<rect class="sequence-pause" x="0" y="${y}" width="${width}" height="30"/>` +
          texts([text], width / 2, y + 20, "sequence-quiet"),
      );
      y += 30;
    } else if (to === undefined) {
      const wide = Math.min(lane - 8, 230);
      const lines = wrapped(text, wide - 16 - (mark ? 2 * R + 4 : 0), size);
      const height = lines.length * LINE + 12;
      const x = center(from) - wide / 2;
      y += 12;
      parts.push(
        `<rect class="sequence-note" x="${x}" y="${y}" width="${wide}" height="${height}" rx="6"/>` +
          texts(lines, center(from) + (mark ? R + 2 : 0), y + 19) +
          (mark ? circle(mark, x + R + 6, y + height / 2) : ""),
      );
      y += height;
    } else {
      const sign = to > from ? 1 : -1;
      const [start, end] = [center(from) + sign * 5, center(to) - sign * 5];
      const room = Math.abs(end - start) - 12 - (mark ? 2 * R + 4 : 0);
      const lines = wrapped(text, room, size);
      const middle = (start + end) / 2 + (mark ? R + 2 : 0);
      y += GAP.above;
      const height = lines.length * LINE;
      // Its longest line says where the number stands.
      const half = (Math.max(...lines.map((line) => line.length)) * size * 0.53) / 2;
      parts.push(
        texts(lines, middle, y + 9, "sequence-label") +
          (mark ? circle(mark, Math.round(middle - half - R - 5), y + height / 2 - 4) : ""),
      );
      y += height - 4 + GAP.below;
      parts.push(
        `<path class="sequence-arrow" d="M${start} ${y}H${end}M${end - sign * 6} ${y - 5}L${end} ${y}L${end - sign * 6} ${y + 5}"/>`,
      );
    }
  }
  const height = y + 22;
  const heads = lanes.map(
    (title, index) =>
      `<path class="sequence-lane" d="M${center(index)} 36V${height}"/>` +
      `<rect class="sequence-head" x="${center(index) - Math.min(lane - 8, 150) / 2}" y="1" width="${Math.min(lane - 8, 150)}" height="34" rx="8"/>` +
      texts([title], center(index), 23, "sequence-title"),
  );
  return `<svg class="sequence-${name}" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${heads.join("")}${parts.join("")}</svg>`;
}

/** What a screen reader says in place of the drawing. */
function spoken({ lanes, events }: ReturnType<typeof parse>): string {
  return events
    .map(({ from, to, text }) => {
      if (from === undefined) return `${text}.`;
      const who = to === undefined ? lanes[from] : `${lanes[from]} to ${lanes[to]}`;
      return `${who}: ${text}.`;
    })
    .join(" ");
}

export function drawSequence(source: string): string {
  const sequence = parse(source);
  const label = escaped(spoken(sequence)).replaceAll('"', "&quot;");
  return (
    `<div class="sequence" role="img" aria-label="${label}" v-pre>` +
    `${draw(sequence, 688, "wide")}${draw(sequence, 342, "narrow")}</div>`
  );
}
