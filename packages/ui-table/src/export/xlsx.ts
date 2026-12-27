// An `.xlsx` is a zip with a few XML files. This writes one, page by page, and imports nothing.

/** How Excel shows a number or a date. */
export interface XlsxFormat {
  /** An ISO 4217 code, shown before the number: `EUR 1,234.50`. */
  currency?: string;
  /** Shown behind the number: `12 kg`. */
  unit?: string;
  /** The digits after the decimal point. */
  digits?: number;
  /** The value is a date, in the style of the reader's Excel: the day alone, or with its time. */
  date?: "day" | "time";
}

/**
 * What a cell can hold. A `Date` is a day with its time, in the `timeZone` of the book. A text is
 * always a text, also one that looks like a number or a formula. With a `format` a text can be an
 * exact number (`"12.50"`) or a date: `"2026-10-05"`, `"2026-10-05T14:30"`.
 */
export type XlsxValue = string | number | boolean | Date | null | undefined;
export type XlsxCell = XlsxValue | { value: XlsxValue; format?: XlsxFormat };

export interface XlsxColumn {
  label: string;
  /** In characters. Without it as wide as the label needs, and 12 at least. */
  width?: number;
}

export interface XlsxRowStyle {
  bold?: boolean;
  /** How deep the rows stand in the groups above them, 7 at most: Excel can fold them. */
  level?: number;
}

export interface XlsxSheetOptions {
  /** The header has the filter buttons of Excel. Default `true`. */
  filter?: boolean;
  /** The largest `level` of the rows to come: the room for the buttons that fold them. */
  levels?: number;
}

export interface XlsxSheet {
  /** The name in the file: Excel does not take every one, nor the same one twice. */
  readonly name: string;
  /** Rows so far, without the header. */
  readonly rowCount: number;
  /** Writes rows at the end. Wait for the promise: then no more than one page is held. */
  add: (rows: readonly (readonly XlsxCell[])[], style?: XlsxRowStyle) => Promise<void>;
  /** The rows added from here on are notes or totals: the filter buttons leave them alone. */
  endData: () => void;
}

export interface XlsxBook {
  /** The sheets stand in the file in the order of these calls. Any of them takes rows at any time. */
  sheet: (name: string, columns: readonly XlsxColumn[], options?: XlsxSheetOptions) => XlsxSheet;
  /** The texts that were longer than a cell can hold: they end with "…". */
  readonly cutTexts: number;
  finish: () => Promise<Blob>;
}

export interface XlsxOptions {
  /** The IANA time zone that a `Date` is written in, as Excel has none. Default: the runtime's. */
  timeZone?: string;
}

/** The rows of a sheet, its header among them. */
export const XLSX_MAX_ROWS = 1_048_576;
const MAX_COLUMNS = 16_384;
const MAX_TEXT = 32_767;
const MAX_NAME = 31;
const MAX_LEVEL = 7;
/** Excel keeps 15 digits of a number, and changes the others to 0. */
const MAX_DIGITS = 15;
const MAX_BYTES = 0xffff_ffff;

export const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PACKAGE = "http://schemas.openxmlformats.org/package/2006";
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

/**
 * Writes an Excel file:
 *
 * ```ts
 * const book = createXlsx();
 * const sheet = book.sheet("Orders", [{ label: "No." }, { label: "Total", width: 14 }]);
 * await sheet.add([[7, { value: 19.99, format: { currency: "EUR", digits: 2 } }]]);
 * const file: Blob = await book.finish();
 * ```
 *
 * The rows are packed as they come. The same rows give the same bytes.
 */
export function createXlsx({ timeZone }: XlsxOptions = {}): XlsxBook {
  const styles = createStyles();
  const wallClock = createWallClock(timeZone);
  const names = new Set<string>();
  const sheets: { name: string; filter: () => string | undefined; end: () => Promise<Part> }[] = [];
  let cutTexts = 0;

  function text(value: string): string {
    if (value.length <= MAX_TEXT) return escapeText(value);
    cutTexts++;
    return escapeText(`${value.slice(0, MAX_TEXT - 1).replace(/[\uD800-\uDBFF]$/, "")}…`);
  }

  function cell(ref: string, given: XlsxCell, bold: boolean): string {
    const isPlain = typeof given !== "object" || given === null || given instanceof Date;
    const value = isPlain ? given : given.value;
    const format = isPlain ? undefined : given.format;
    const styled = (style: Partial<Style>) => {
      const s = styles.indexOf({ bold, ...style });
      return s ? ` s="${s}"` : "";
    };
    if (value === null || value === undefined || value === "") {
      return bold ? `<c r="${ref}"${styled({})}/>` : "";
    }
    if (typeof value === "boolean") return `<c r="${ref}"${styled({})} t="b"><v>${+value}</v></c>`;
    const words = (string: string, isQuoted: boolean) =>
      `<c r="${ref}"${styled({ isQuoted })} t="inlineStr"><is><t xml:space="preserve">${text(string)}</t></is></c>`;

    if (value instanceof Date || format?.date) {
      const day = format?.date === "day";
      const clock = value instanceof Date ? wallClock(value) : String(value);
      const serial = serialOf(clock, day);
      if (serial === undefined) return words(day ? clock.slice(0, 10) : clock, false);
      return `<c r="${ref}"${styled({ code: day ? DAY : MOMENT })}><v>${serial}</v></c>`;
    }
    const isNumber = typeof value === "number" || format !== undefined;
    const number = isNumber ? numberOf(value) : undefined;
    if (number !== undefined) {
      const code = (format && codeOf(format)) || (isLongWhole(number) ? "0" : "");
      return `<c r="${ref}"${styled({ code })}><v>${number}</v></c>`;
    }
    // A mark of Excel that the text stays one when somebody edits the cell.
    return words(String(value), isNumber || /^[=+\-@\t\r]/.test(value as string));
  }

  function sheet(
    given: string,
    columns: readonly XlsxColumn[],
    { filter = true, levels = 0 }: XlsxSheetOptions = {},
  ): XlsxSheet {
    if (columns.length > MAX_COLUMNS) {
      throw new Error(`[atscript-ui] A sheet of Excel has ${MAX_COLUMNS} columns at most.`);
    }
    const name = sheetName(given, names);
    const letters = columns.map((_, i) => columnName(i));
    const part = createPart();
    let rows = 0;
    let lastData: number | undefined;

    const line = (cells: readonly XlsxCell[], { bold = false, level = 0 }: XlsxRowStyle) => {
      if (rows >= XLSX_MAX_ROWS) {
        throw new Error(`[atscript-ui] A sheet of Excel has ${XLSX_MAX_ROWS} rows at most.`);
      }
      const row = ++rows;
      let out = `<row r="${row}"`;
      if (level > 0) out += ` outlineLevel="${Math.min(level, MAX_LEVEL)}"`;
      out += ">";
      for (let i = 0; i < letters.length; i++) out += cell(letters[i]! + row, cells[i], bold);
      return `${out}</row>`;
    };

    const isFirst = sheets.length === 0;
    const widths = columns.map(({ label, width }, i) => {
      const own = width ?? Math.min(60, Math.max(12, label.length + 4));
      return `<col min="${i + 1}" max="${i + 1}" width="${own}" customWidth="1"/>`;
    });
    let opened: Promise<void> | undefined;
    const open = () =>
      (opened ??= part.write(
        `${HEAD}<worksheet xmlns="${MAIN}"><sheetPr><outlinePr summaryBelow="0"/></sheetPr>` +
          `<sheetViews><sheetView${isFirst ? ' tabSelected="1"' : ""} workbookViewId="0">` +
          '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
          '<selection pane="bottomLeft"/></sheetView></sheetViews>' +
          `<sheetFormatPr defaultRowHeight="15"${
            levels > 0 ? ` outlineLevelRow="${Math.min(levels, MAX_LEVEL)}"` : ""
          }/>` +
          (widths.length > 0 ? `<cols>${widths.join("")}</cols>` : "") +
          `<sheetData>${line(
            columns.map(({ label }) => label),
            { bold: true },
          )}`,
      ));

    const area = (absolute: string) => {
      if (!filter || letters.length === 0) return undefined;
      const end = lastData ?? Math.max(rows, 1);
      return `${absolute}A${absolute}1:${absolute}${letters.at(-1)!}${absolute}${end}`;
    };
    sheets.push({
      name,
      filter: () => area("$"),
      async end() {
        await open();
        const ref = area("");
        await part.write(
          `</sheetData>${ref ? `<autoFilter ref="${ref}"/>` : ""}` +
            '<pageMargins left="0.7" right="0.7" top="0.75" bottom="0.75" header="0.3" footer="0.3"/>' +
            "</worksheet>",
        );
        return part.end();
      },
    });

    return {
      name,
      get rowCount() {
        return Math.max(0, rows - 1);
      },
      async add(list, style = {}) {
        await open();
        let xml = "";
        for (const cells of list) xml += line(cells, style);
        await part.write(xml);
      },
      endData() {
        lastData ??= Math.max(rows, 1);
      },
    };
  }

  return {
    sheet,
    get cutTexts() {
      return cutTexts;
    },
    async finish() {
      if (sheets.length === 0) sheet("Sheet", [], { filter: false });
      const parts: [path: string, part: Part][] = [];
      const small = async (path: string, xml: string) => {
        const part = createPart();
        await part.write(HEAD + xml);
        parts.push([path, await part.end()]);
      };
      const ids = sheets.map((_, i) => i + 1);
      await small("[Content_Types].xml", contentTypes(ids));
      await small("_rels/.rels", relations([["officeDocument", "xl/workbook.xml"]]));
      await small("xl/workbook.xml", workbook(sheets.map((s) => [s.name, s.filter()])));
      await small(
        "xl/_rels/workbook.xml.rels",
        relations([
          ...ids.map((id): [string, string] => ["worksheet", `worksheets/sheet${id}.xml`]),
          ["styles", "styles.xml"],
        ]),
      );
      for (const [i, { end }] of sheets.entries()) {
        parts.push([`xl/worksheets/sheet${i + 1}.xml`, await end()]);
      }
      await small("xl/styles.xml", styles.xml());
      return zip(parts);
    },
  };
}

// ── Values ───────────────────────────────────────────────────

const DAY = 14;
const MOMENT = 22;
const PLAIN_NUMBER = /^-?\d+(?:\.\d+)?$/;

/** A number as the file has it; `undefined` for what is none, or has more digits than Excel keeps. */
function numberOf(value: string | number): string | undefined {
  if (typeof value === "string") {
    if (!PLAIN_NUMBER.test(value)) return undefined;
    return isTooLong(value) ? undefined : value;
  }
  if (!Number.isFinite(value)) return undefined;
  // A fraction is rounded there as everywhere; a whole number would name something else.
  const text = String(value);
  return Number.isInteger(value) && Math.abs(value) < 1e21 && isTooLong(text) ? undefined : text;
}
/** The digits that count: without zeros before the first and behind the last one. */
const digitsOf = (text: string): number => {
  const [whole = "", fraction = ""] = text.replace("-", "").split(".");
  return (whole + fraction.replace(/0+$/, "")).replace(/^0+/, "").replace(/0+$/, "").length;
};
const isTooLong = (text: string): boolean =>
  text.length > MAX_DIGITS && digitsOf(text) > MAX_DIGITS;
/** Without a format Excel shows a number of 12 digits as `1.23457E+11`. */
const isLongWhole = (number: string): boolean => /^-?\d{12,}$/.test(number);

/** The code of a number format; empty for none. */
function codeOf({ currency, unit, digits }: XlsxFormat): string {
  // What a user typed must not end the quoted part.
  const clean = (name: string) => name.replace(/["[\]\\\p{Cc}]/gu, "").slice(0, 40);
  const fraction = digits ? `.${"0".repeat(Math.min(digits, 30))}` : "";
  let code = digits === undefined ? "" : `0${fraction}`;
  if (currency) {
    const own = digits === undefined ? "#,##0.##########" : `#,##0${fraction}`;
    code = `[$${clean(currency)}] ${own}`;
  }
  return unit ? `${code || "General"}" ${clean(unit)}"` : code;
}

const DAY_MS = 86_400_000;
const START = Date.UTC(1899, 11, 30);
/** Excel has a 29 February 1900, so days before March of that year have other numbers. */
const FIRST = Date.UTC(1900, 2, 1);
const LAST = Date.UTC(10_000, 0, 1);

/** The number of a time on the clock, `2026-10-05T14:30`; `undefined` when Excel has no such date. */
function serialOf(clock: string, isDay: boolean): number | undefined {
  const match = /^(\d{4}-\d\d-\d\d)(?:[T ](\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?))?$/.exec(clock);
  if (!match) return undefined;
  const ms = Date.parse(`${match[1]}T${(!isDay && match[2]) || "00:00"}Z`);
  // `Date` reads 30 February as 2 March.
  const exists =
    ms >= FIRST && ms < LAST && new Date(ms).getUTCDate() === Number(match[1]!.slice(8));
  return exists ? Number(((ms - START) / DAY_MS).toFixed(9)) : undefined;
}

/** What a clock in the zone shows at a moment: `2026-10-05T14:30:00`. */
function createWallClock(timeZone: string | undefined): (moment: Date) => string {
  let format: Intl.DateTimeFormat | undefined;
  /** By day: how far the clock is ahead of UTC; `undefined` on a day on which that changes. */
  const offsets = new Map<number, number | undefined>();
  const offsetAt = (ms: number) => Date.parse(`${read(new Date(ms))}Z`) - ms;

  function read(moment: Date): string {
    format ??= new Intl.DateTimeFormat("en-US", {
      timeZone,
      calendar: "gregory",
      numberingSystem: "latn",
      hourCycle: "h23",
      era: "short",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    const parts: Partial<Record<Intl.DateTimeFormatPartTypes, string>> = {};
    for (const { type, value } of format.formatToParts(moment)) parts[type] = value;
    if (parts.era?.startsWith("B")) return moment.toISOString();
    const { year, month, day, hour, minute, second } = parts;
    return `${year!.padStart(4, "0")}-${month}-${day}T${hour}:${minute}:${second}`;
  }

  return (moment) => {
    const ms = moment.getTime();
    if (Number.isNaN(ms)) return "";
    if (ms < FIRST || ms >= LAST - DAY_MS) return read(moment);
    // WHY: the formatter is slow, and no zone changes its clock twice within a day: with the same
    // offset at both ends it is asked once for all moments of that day.
    const day = Math.floor(ms / DAY_MS);
    if (!offsets.has(day)) {
      const offset = offsetAt(day * DAY_MS);
      offsets.set(day, offset === offsetAt((day + 1) * DAY_MS) ? offset : undefined);
    }
    const offset = offsets.get(day);
    return offset === undefined ? read(moment) : new Date(ms + offset).toISOString().slice(0, 19);
  };
}

/**
 * Characters that XML cannot hold are written as Excel does (`_x0001_`), and a text that looks like
 * that keeps its letters.
 */
function escapeText(text: string): string {
  return text
    .replace(/_(?=x[\dA-Fa-f]{4}_)/g, "_x005F_")
    .replace(/\r\n?/g, "\n")
    .replace(/[&<>]/g, (c) => (c === "&" ? "&amp;" : c === "<" ? "&lt;" : "&gt;"))
    .replace(/[\uFFFE\uFFFF]|\p{Cs}/gu, "\uFFFD")
    .replace(
      // eslint-disable-next-line no-control-regex
      /[\x00-\x08\v\f\x0E-\x1F]/g,
      (c) => `_x${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}_`,
    );
}
const escapeAttribute = (text: string): string =>
  escapeText(text).replaceAll('"', "&quot;").replaceAll("\n", " ").replaceAll("\t", " ");

// ── Names ────────────────────────────────────────────────────

/** `A`, `Z`, `AA`. */
function columnName(index: number): string {
  let name = "";
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) {
    name = String.fromCharCode(65 + ((n - 1) % 26)) + name;
  }
  return name;
}

/** `given` as Excel takes it: 31 characters, without `[]:*?/\`, and no other sheet has it. */
function sheetName(given: string, taken: Set<string>): string {
  const cut = (text: string, length: number) =>
    text
      .slice(0, length)
      .replace(/[\uD800-\uDBFF]$/, "")
      .replace(/[' ]+$/, "");
  const clean = given.replace(/[[\]:*?/\\\p{Cc}]+/gu, " ").replace(/^[' ]+/, "");
  // Excel keeps "History" for itself.
  const base = /^history$/i.test(clean.trim()) ? `${clean.trim()}_` : clean;
  let name = cut(base, MAX_NAME) || "Sheet";
  for (let n = 2; taken.has(name.toLowerCase()); n++) {
    const end = ` (${n})`;
    name = (cut(base, MAX_NAME - end.length) || "Sheet") + end;
  }
  taken.add(name.toLowerCase());
  return name;
}

// ── Styles ───────────────────────────────────────────────────

interface Style {
  bold: boolean;
  /** Marks a text that must stay one. */
  isQuoted: boolean;
  /** A format of our own, or the number of one that Excel has. */
  code: string | number;
}

function createStyles() {
  /** By their code, then by the other two. */
  const known = new Map<string | number, number[]>();
  const codes = new Map<string, number>();
  const list: string[] = [];
  function indexOf({ bold = false, isQuoted = false, code = "" }: Partial<Style>): number {
    let own = known.get(code);
    if (!own) known.set(code, (own = []));
    const at = +bold + 2 * +isQuoted;
    if (own[at] !== undefined) return own[at];
    let id = typeof code === "number" ? code : 0;
    if (typeof code === "string" && code) {
      id = codes.get(code) ?? 164 + codes.size;
      codes.set(code, id);
    }
    const index = (own[at] = list.length);
    list.push(
      `<xf numFmtId="${id}" fontId="${+bold}" fillId="0" borderId="0" xfId="0"` +
        `${id ? ' applyNumberFormat="1"' : ""}${bold ? ' applyFont="1"' : ""}` +
        `${isQuoted ? ' quotePrefix="1"' : ""}/>`,
    );
    return index;
  }
  // The first one is that of a cell without a style.
  indexOf({});
  return {
    indexOf,
    xml() {
      const formats = [...codes].map(
        ([code, id]) => `<numFmt numFmtId="${id}" formatCode="${escapeAttribute(code)}"/>`,
      );
      const font = (bold: string) =>
        `<font>${bold}<sz val="11"/><name val="Calibri"/><family val="2"/></font>`;
      return (
        `<styleSheet xmlns="${MAIN}">` +
        (formats.length > 0 ? `<numFmts count="${codes.size}">${formats.join("")}</numFmts>` : "") +
        `<fonts count="2">${font("")}${font("<b/>")}</fonts>` +
        '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
        '<fill><patternFill patternType="gray125"/></fill></fills>' +
        '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
        '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
        `<cellXfs count="${list.length}">${list.join("")}</cellXfs>` +
        '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>' +
        "</styleSheet>"
      );
    },
  };
}

// ── The small files ──────────────────────────────────────────

function contentTypes(sheets: readonly number[]): string {
  const type = (name: string, kind: string) =>
    `<Override PartName="/xl/${name}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${kind}+xml"/>`;
  return (
    `<Types xmlns="${PACKAGE}/content-types">` +
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    type("workbook", "sheet.main") +
    sheets.map((id) => type(`worksheets/sheet${id}`, "worksheet")).join("") +
    `${type("styles", "styles")}</Types>`
  );
}

const relations = (list: readonly [type: string, target: string][]): string =>
  `<Relationships xmlns="${PACKAGE}/relationships">${list
    .map(
      ([type, target], i) =>
        `<Relationship Id="rId${i + 1}" Type="${RELATIONS}/${type}" Target="${target}"/>`,
    )
    .join("")}</Relationships>`;

function workbook(sheets: readonly [name: string, filter: string | undefined][]): string {
  const filters = sheets.flatMap(([name, filter], i) =>
    filter
      ? [
          `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">` +
            `${escapeText(`'${name.replaceAll("'", "''")}'!${filter}`)}</definedName>`,
        ]
      : [],
  );
  return (
    `<workbook xmlns="${MAIN}" xmlns:r="${RELATIONS}"><bookViews><workbookView/></bookViews><sheets>` +
    sheets
      .map(
        ([name], i) =>
          `<sheet name="${escapeAttribute(name)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`,
      )
      .join("") +
    `</sheets>${filters.length > 0 ? `<definedNames>${filters.join("")}</definedNames>` : ""}</workbook>`
  );
}

// ── The zip ──────────────────────────────────────────────────

type Bytes = Uint8Array<ArrayBuffer>;

/** A finished file of the zip. */
interface Part {
  chunks: Bytes[];
  /** Whether `chunks` are compressed. */
  isPacked: boolean;
  packed: number;
  size: number;
  crc: number;
}

let crcTable: Uint32Array | undefined;
/** Goes on from the CRC-32 of the bytes before (at first 0). */
function crc32(bytes: Bytes, before: number): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c;
    }
  }
  let crc = ~before;
  for (let i = 0; i < bytes.length; i++) crc = crcTable[(crc ^ bytes[i]!) & 255]! ^ (crc >>> 8);
  return ~crc >>> 0;
}

/** Takes the text of a file and keeps only what is packed of it. */
function createPart() {
  const chunks: Bytes[] = [];
  const encoder = new TextEncoder();
  const packer = createPacker();
  const writer = packer?.writable.getWriter();
  const reading = packer && collect(packer.readable, chunks);
  // Told by `write` or `end`, whichever comes first.
  reading?.catch(() => {});
  let size = 0;
  let crc = 0;

  return {
    async write(xml: string): Promise<void> {
      if (!xml) return;
      const bytes = encoder.encode(xml);
      size += bytes.length;
      if (size > MAX_BYTES) throw new Error("[atscript-ui] The sheet is larger than 4 GB.");
      crc = crc32(bytes, crc);
      if (writer) await writer.write(bytes);
      else chunks.push(bytes);
    },
    async end(): Promise<Part> {
      if (writer) {
        await writer.close();
        await reading;
      }
      let packed = 0;
      for (const chunk of chunks) packed += chunk.length;
      return { chunks, isPacked: writer !== undefined, packed, size, crc };
    },
  };
}

function createPacker(): CompressionStream | undefined {
  try {
    return new CompressionStream("deflate-raw");
  } catch {
    // An older browser: the file is larger, and just as good.
    return undefined;
  }
}

async function collect(stream: ReadableStream<Bytes>, chunks: Bytes[]): Promise<void> {
  const reader = stream.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    chunks.push(value);
  }
}

/** 1 January 1980, the first day a zip knows: the same rows give the same file. */
const ZIP_DATE = 0x21;

function zip(parts: readonly [path: string, part: Part][]): Blob {
  const encoder = new TextEncoder();
  const out: Bytes[] = [];
  const index: Bytes[] = [];
  let offset = 0;
  for (const [path, { chunks, isPacked, packed, size, crc }] of parts) {
    const name = encoder.encode(path);
    const about: [bytes: 2 | 4, value: number][] = [
      [2, 20],
      [2, 0],
      [2, isPacked ? 8 : 0],
      [2, 0],
      [2, ZIP_DATE],
      [4, crc],
      [4, packed],
      [4, size],
      [2, name.length],
      [2, 0],
    ];
    const head = record([[4, 0x04034b50], ...about], name);
    index.push(
      record(
        [[4, 0x02014b50], [2, 20], ...about, [2, 0], [2, 0], [2, 0], [4, 0], [4, offset]],
        name,
      ),
    );
    out.push(head, ...chunks);
    offset += head.length + packed;
  }
  const length = index.reduce((sum, { length }) => sum + length, 0);
  if (offset + length > MAX_BYTES) throw new Error("[atscript-ui] The file is larger than 4 GB.");
  const end = record([
    [4, 0x06054b50],
    [2, 0],
    [2, 0],
    [2, parts.length],
    [2, parts.length],
    [4, length],
    [4, offset],
    [2, 0],
  ]);
  return new Blob([...out, ...index, end], { type: XLSX_TYPE });
}

/** Numbers one after the other, the low byte first, and a name behind them. */
function record(
  fields: readonly (readonly [bytes: 2 | 4, value: number])[],
  name: Bytes = new Uint8Array(),
): Bytes {
  const length = fields.reduce((sum, [bytes]) => sum + bytes, 0);
  const out = new Uint8Array(length + name.length);
  const view = new DataView(out.buffer);
  let at = 0;
  for (const [bytes, value] of fields) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  out.set(name, length);
  return out;
}
