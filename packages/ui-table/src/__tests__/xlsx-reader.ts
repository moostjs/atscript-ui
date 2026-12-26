import assert from "node:assert/strict";
import { inflateRawSync } from "node:zlib";

/** The files of a zip, read by its index as a reader does; every length and sum is checked. */
export async function unzip(file: Blob): Promise<Map<string, string>> {
  const bytes = Buffer.from(await file.arrayBuffer());
  const end = bytes.length - 22;
  assert.equal(bytes.readUInt32LE(end), 0x06054b50);
  const files = new Map<string, string>();
  let at = bytes.readUInt32LE(end + 16);
  assert.equal(at + bytes.readUInt32LE(end + 12), end);
  for (let n = bytes.readUInt16LE(end + 10); n > 0; n--) {
    assert.equal(bytes.readUInt32LE(at), 0x02014b50);
    const [method, crc, packed, size] = [
      bytes.readUInt16LE(at + 10),
      bytes.readUInt32LE(at + 16),
      bytes.readUInt32LE(at + 20),
      bytes.readUInt32LE(at + 24),
    ];
    const nameLength = bytes.readUInt16LE(at + 28);
    const name = bytes.toString("utf8", at + 46, at + 46 + nameLength);
    const local = bytes.readUInt32LE(at + 42);
    assert.equal(bytes.readUInt32LE(local), 0x04034b50);
    // What stands before the file is the same as in the index.
    assert.deepEqual(bytes.subarray(local + 4, local + 30), bytes.subarray(at + 6, at + 32));
    const start = local + 30 + nameLength;
    const data = bytes.subarray(start, start + packed);
    const plain = method === 8 ? inflateRawSync(data) : data;
    assert.deepEqual([plain.length, crcOf(plain)], [size, crc]);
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

const decode = (xml: string) =>
  xml
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

/** A row of a sheet: numbers with their format behind a `|`, a date as its number. */
export interface ReadRow {
  cells: (string | number | boolean | null)[];
  level: number;
  bold: boolean;
}

/** The sheets of an Excel file by name, their header first. `12.5|0.00`: a number with a format. */
export async function readSheets(file: Blob): Promise<Map<string, ReadRow[]>> {
  const files = await unzip(file);
  const styles = files.get("xl/styles.xml")!;
  const codes = new Map(
    [...styles.matchAll(/<numFmt numFmtId="(\d+)" formatCode="([^"]*)"/g)].map(
      ([, id, code]) => [id!, decode(code!)] as const,
    ),
  );
  const list = /<cellXfs[^>]*>(.*)<\/cellXfs>/s.exec(styles)![1]!.match(/<xf [^>]*\/>/g)!;
  const names = [...files.get("xl/workbook.xml")!.matchAll(/<sheet name="([^"]*)"/g)];
  const sheets = new Map<string, ReadRow[]>();
  for (const [i, [, name]] of names.entries()) {
    const xml = files.get(`xl/worksheets/sheet${i + 1}.xml`)!;
    const rows = [...xml.matchAll(/<row r="\d+"(?: outlineLevel="(\d)")?>(.*?)<\/row>/gs)];
    sheets.set(
      decode(name!),
      rows.map(([, level, inner]) => {
        const row: ReadRow = { cells: [], level: Number(level ?? 0), bold: false };
        for (const [, ref, attributes, content = ""] of inner!.matchAll(
          /<c r="([A-Z]+)\d+"([^>]*?)(?:\/>|>(.*?)<\/c>)/gs,
        )) {
          const index = [...ref!].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
          while (row.cells.length < index) row.cells.push(null);
          const style = list[Number(/ s="(\d+)"/.exec(attributes!)?.[1] ?? 0)]!;
          row.bold ||= style.includes('fontId="1"');
          const id = /numFmtId="(\d+)"/.exec(style)![1]!;
          const number = /<v>(.*?)<\/v>/.exec(content)?.[1];
          const text = /<t [^>]*>(.*?)<\/t>/s.exec(content)?.[1];
          row.cells.push(
            number === undefined
              ? text === undefined
                ? null
                : decode(text)
              : attributes!.includes('t="b"')
                ? number === "1"
                : id === "0"
                  ? Number(number)
                  : `${number}|${codes.get(id) ?? `#${id}`}`,
          );
        }
        return row;
      }),
    );
  }
  return sheets;
}
