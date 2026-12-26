import { inflateRawSync } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createXlsx, XLSX_MAX_ROWS, type XlsxCell, type XlsxOptions } from "./xlsx";

/** The files of a zip, read by its index as a reader does; every length and sum is checked. */
async function unzip(file: Blob): Promise<Map<string, string>> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const end = bytes.length - 22;
  expect(bytes.readUInt32LE(end)).toBe(0x06054b50);
  const files = new Map<string, string>();
  let at = bytes.readUInt32LE(end + 16);
  expect(at + bytes.readUInt32LE(end + 12)).toBe(end);
  for (let n = bytes.readUInt16LE(end + 10); n > 0; n--) {
    expect(bytes.readUInt32LE(at)).toBe(0x02014b50);
    const [method, crc, packed, size] = [
      bytes.readUInt16LE(at + 10),
      bytes.readUInt32LE(at + 16),
      bytes.readUInt32LE(at + 20),
      bytes.readUInt32LE(at + 24),
    ];
    const nameLength = bytes.readUInt16LE(at + 28);
    const name = bytes.toString("utf8", at + 46, at + 46 + nameLength);
    const local = bytes.readUInt32LE(at + 42);
    expect(bytes.readUInt32LE(local)).toBe(0x04034b50);
    // What stands before the file is the same as in the index.
    expect(bytes.subarray(local + 4, local + 30)).toEqual(bytes.subarray(at + 6, at + 32));
    const start = local + 30 + nameLength;
    const data = bytes.subarray(start, start + packed);
    const plain = method === 8 ? inflateRawSync(data) : data;
    expect([plain.length, crcOf(plain)]).toEqual([size, crc]);
    files.set(name, plain.toString("utf8"));
    at += 46 + nameLength;
  }
  return files;
}
function crcOf(bytes: Uint8Array): number {
  let crc = ~0;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
  }
  return ~crc >>> 0;
}

/** The XML of one cell, with the format its style names. */
async function written(value: XlsxCell, options?: XlsxOptions) {
  const book = createXlsx(options);
  await book.sheet("A", [{ label: "x" }]).add([[value]]);
  const files = await unzip(await book.finish());
  const cell = /<row r="2">(.*?)<\/row>/s.exec(files.get("xl/worksheets/sheet1.xml")!)![1]!;
  const styles = files.get("xl/styles.xml")!;
  const index = Number(/ s="(\d+)"/.exec(cell)?.[1] ?? 0);
  const list = /<cellXfs[^>]*>(.*)<\/cellXfs>/s.exec(styles)![1]!;
  const style = list.match(/<xf [^>]*\/>/g)![index]!;
  const id = /numFmtId="(\d+)"/.exec(style)![1]!;
  const code = new RegExp(`numFmtId="${id}" formatCode="([^"]*)"`).exec(styles)?.[1];
  const format = code?.replaceAll("&quot;", '"') ?? (id === "0" ? "" : `#${id}`);
  return { cell, format, isQuoted: style.includes("quotePrefix") };
}
const valueOf = (cell: string) => /<v>(.*)<\/v>/.exec(cell)?.[1];
const textOf = (cell: string) => /<t xml:space="preserve">(.*)<\/t>/s.exec(cell)?.[1];

afterEach(() => vi.unstubAllGlobals());

describe("values", () => {
  it.each<[XlsxCell, string, string]>([
    [7, "7", ""],
    [-0.5, "-0.5", ""],
    [0.1 + 0.2, "0.30000000000000004", ""],
    [123456789012, "123456789012", "0"],
    [{ value: 19.99, format: { currency: "EUR", digits: 2 } }, "19.99", "[$EUR] #,##0.00"],
    [{ value: "1234", format: { currency: "JPY", digits: 0 } }, "1234", "[$JPY] #,##0"],
    [{ value: "1.234", format: { currency: "KWD", digits: 3 } }, "1.234", "[$KWD] #,##0.000"],
    [{ value: "12.50", format: { digits: 2 } }, "12.50", "0.00"],
    [{ value: 5, format: { digits: 0 } }, "5", "0"],
    [{ value: 1.5, format: { unit: "kg" } }, "1.5", 'General" kg"'],
    [{ value: 40, format: { unit: "%", digits: 1 } }, "40", '0.0" %"'],
    [{ value: 1, format: { unit: 'k"g]' } }, "1", 'General" kg"'],
    [{ value: "123456789012345", format: {} }, "123456789012345", "0"],
    [{ value: "2026-10-05", format: { date: "day" } }, "46300", "#14"],
    [{ value: "2026-10-05T14:30", format: { date: "time" } }, "46300.604166667", "#22"],
    [{ value: "1900-03-01", format: { date: "day" } }, "61", "#14"],
  ])("the number %o", async (value, number, format) => {
    const { cell, ...style } = await written(value);
    expect(valueOf(cell)).toBe(number);
    expect(style).toEqual({ format, isQuoted: false });
  });

  it("a moment is what the clock shows in the zone, also in summer time", async () => {
    const summer = new Date("2026-07-01T22:30:00Z");
    const winter = new Date("2026-01-01T22:30:00Z");
    const day = (value: Date) => ({ value, format: { date: "day" as const } });
    const inZone = async (value: XlsxCell, timeZone: string) =>
      valueOf((await written(value, { timeZone })).cell);
    expect(await inZone(summer, "Europe/Berlin")).toBe("46205.020833333");
    expect(await inZone(day(summer), "Europe/Berlin")).toBe("46205");
    expect(await inZone(day(summer), "UTC")).toBe("46204");
    expect(await inZone(winter, "Europe/Berlin")).toBe("46023.979166667");
    expect(await inZone(winter, "America/New_York")).toBe("46023.729166667");
    // The hour that comes twice in autumn, and midnight.
    expect(await inZone(new Date("2026-10-25T00:30:00Z"), "Europe/Berlin")).toBe("46320.104166667");
    expect(await inZone(new Date("2026-06-30T22:00:00Z"), "Europe/Berlin")).toBe("46204");
  });

  it.each<[XlsxCell, string]>([
    [{ value: "1899-12-31", format: { date: "day" } }, "1899-12-31"],
    [{ value: "2026-02-30", format: { date: "day" } }, "2026-02-30"],
    [{ value: "soon", format: { date: "time" } }, "soon"],
    [new Date(Number.NaN), ""],
    [Number.NaN, "NaN"],
    [{ value: "n/a", format: { digits: 2 } }, "n/a"],
    [{ value: "1234567890123456", format: {} }, "1234567890123456"],
    [{ value: "12345678901234.56", format: { digits: 2 } }, "12345678901234.56"],
    [9007199254740991, "9007199254740991"],
  ])("%o stays a text", async (value, text) => {
    const { cell } = await written(value);
    expect(valueOf(cell)).toBeUndefined();
    expect(textOf(cell)).toBe(text);
  });

  it("nothing, a boolean and a text", async () => {
    for (const value of [null, undefined, ""]) expect((await written(value)).cell).toBe("");
    expect((await written(true)).cell).toBe('<c r="A2" t="b"><v>1</v></c>');
    expect((await written("007")).cell).toBe(
      '<c r="A2" t="inlineStr"><is><t xml:space="preserve">007</t></is></c>',
    );
  });

  it("a text that could be a formula stays one, also after it is edited", async () => {
    for (const value of ['=HYPERLINK("x")', "+49 555", "-1+1", "@SUM(A1)", "\t=1"]) {
      const { cell, isQuoted } = await written(value);
      expect([textOf(cell), isQuoted]).toEqual([value.replaceAll('"', '"'), true]);
      expect(cell).not.toContain("<f>");
    }
    expect((await written("a=b")).isQuoted).toBe(false);
  });

  it("hostile texts break nothing", async () => {
    const texts: [string, string][] = [
      ["<b>&amp;]]>", "&lt;b&gt;&amp;amp;]]&gt;"],
      ["a\0b\u001Bc", "a_x0000_b_x001B_c"],
      ["_x0041_ _x41_", "_x005F_x0041_ _x41_"],
      ["one\r\ntwo\rthree", "one\ntwo\nthree"],
      ["\uD800 \uDC00 \uFFFF", "\uFFFD \uFFFD \uFFFD"],
      ["Zoë 😀", "Zoë 😀"],
    ];
    for (const [value, text] of texts) expect(textOf((await written(value)).cell)).toBe(text);
  });

  it("a text longer than a cell can hold is cut, and counted", async () => {
    const book = createXlsx();
    const long = `${"x".repeat(32_765)}😀 and more`;
    await book.sheet("A", [{ label: "x" }]).add([[long], ["y".repeat(32_767)]]);
    const xml = (await unzip(await book.finish())).get("xl/worksheets/sheet1.xml")!;
    expect(xml).toContain(`>${"x".repeat(32_765)}…</t>`);
    expect(xml).toContain(`>${"y".repeat(32_767)}</t>`);
    expect(book.cutTexts).toBe(1);
  });
});

describe("the file", () => {
  it("has the parts of a workbook, a frozen bold header with filter buttons, and rows that fold", async () => {
    const book = createXlsx();
    const orders = book.sheet("Orders", [{ label: "No." }, { label: "A & B", width: 14 }]);
    const groups = book.sheet("Groups", [{ label: "Country" }], { filter: false, levels: 1 });
    await orders.add([[1, "a"]]);
    await groups.add([["DE"]]);
    await orders.add([[2, "b"]]);
    orders.endData();
    await groups.add([["Berlin"]], { level: 1 });
    await orders.add([["Total", null]], { bold: true });
    expect([orders.rowCount, groups.rowCount]).toEqual([3, 2]);
    const files = await unzip(await book.finish());
    expect([...files.keys()]).toEqual([
      "[Content_Types].xml",
      "_rels/.rels",
      "xl/workbook.xml",
      "xl/_rels/workbook.xml.rels",
      "xl/worksheets/sheet1.xml",
      "xl/worksheets/sheet2.xml",
      "xl/styles.xml",
    ]);
    const xml = files.get("xl/worksheets/sheet1.xml")!;
    expect(xml).toContain('state="frozen"');
    expect(xml).toContain('<col min="2" max="2" width="14" customWidth="1"/>');
    expect(xml).toContain('<c r="B1" s="1" t="inlineStr"><is><t xml:space="preserve">A &amp; B<');
    // The line "Total" is not one of the rows that are filtered.
    expect(xml).toContain('<autoFilter ref="A1:B3"/>');
    expect(files.get("xl/workbook.xml")).toContain("'Orders'!$A$1:$B$3</definedName>");
    const folded = files.get("xl/worksheets/sheet2.xml")!;
    expect(folded).toContain('outlineLevelRow="1"');
    expect(folded).toContain('<row r="3" outlineLevel="1">');
    expect(folded).not.toContain("autoFilter");
  });

  it("the same rows give the same bytes, also without a browser that packs", async () => {
    const make = async () => {
      const book = createXlsx();
      await book.sheet("A", [{ label: "x" }]).add([[1], ["a"]]);
      return book.finish();
    };
    const [one, two] = [await make(), await make()];
    expect(Buffer.from(await one.arrayBuffer())).toEqual(Buffer.from(await two.arrayBuffer()));
    expect(one.type).toMatch(/spreadsheetml\.sheet$/);
    vi.stubGlobal("CompressionStream", undefined);
    const stored = await make();
    expect(stored.size).toBeGreaterThan(one.size);
    expect(await unzip(stored)).toEqual(await unzip(one));
  });

  it("names Excel takes: short, without its marks, each one once", async () => {
    const book = createXlsx();
    const names = ["a/b:c", "A B C", "'q'", "", "x".repeat(40), "X".repeat(40), "History"].map(
      (name) => book.sheet(name, []).name,
    );
    expect(names).toEqual([
      "a b c",
      "A B C (2)",
      "q",
      "Sheet",
      "x".repeat(31),
      `${"X".repeat(27)} (2)`,
      "History_",
    ]);
    for (const xml of (await unzip(await book.finish())).values()) expect(xml).not.toContain("NaN");
  });

  it("refuses more than a sheet can hold, and is a file without any sheet", async () => {
    const book = createXlsx();
    expect(() => book.sheet("A", Array(16_385).fill({ label: "x" }))).toThrow("16384 columns");
    expect(XLSX_MAX_ROWS).toBe(1_048_576);
    expect((await unzip(await book.finish())).has("xl/worksheets/sheet1.xml")).toBe(true);
    const names = book.sheet("B", Array(703).fill({ label: "x" }));
    await names.add([[...Array<null>(702).fill(null), 1]]);
    expect(names.rowCount).toBe(1);
  });
});
