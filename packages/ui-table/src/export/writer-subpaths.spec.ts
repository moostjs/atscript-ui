import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * `@atscript/ui-table/csv` and `@atscript/ui-table/xlsx`: the writers on their own, for a server
 * that writes a file without the table engine. Reads the build output: run the
 * package build first (workspace tests read `dist/`).
 */
const root = fileURLToPath(new URL("../..", import.meta.url));
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
  exports: Record<string, Partial<Record<Format, { types: string; default: string }>>>;
};
type Format = "import" | "require";
const fileOf =
  (entry: string) =>
  (format: Format, condition: "types" | "default" = "default") =>
    path.join(root, pkg.exports[entry]?.[format]?.[condition] ?? `<no ${format}>`);

describe.each(["./csv", "./xlsx"])("the %s subpath", (entry) => {
  const file = fileOf(entry);

  it("ships types, ESM and CJS builds that import nothing", () => {
    for (const format of ["import", "require"] as const) {
      for (const built of [file(format), file(format, "types")]) {
        expect(existsSync(built), `${built} (run the build first)`).toBe(true);
        // No dependency is loaded with it.
        expect(readFileSync(built, "utf8"), built).not.toMatch(
          /\bfrom\s+["']|\brequire\(|\bimport\(/,
        );
      }
    }
  });

  it("is no part of the package's main entry", () => {
    const main = readFileSync(fileOf(".")("import"), "utf8");
    if (entry === "./xlsx") expect(main).not.toMatch(/xlsx\.mjs|createXlsx|sheetData/);
  });
});

describe("both module formats", () => {
  it("write CSV", async () => {
    const file = fileOf("./csv");
    const esm = (await import(pathToFileURL(file("import")).href)) as typeof import("./csv");
    const cjs = createRequire(import.meta.url)(file("require")) as typeof import("./csv");
    for (const { toCsv, csvCell } of [esm, cjs]) {
      expect(toCsv(["name", "total"], [["=SUM(A1)", -5]])).toBe("name,total\r\n'=SUM(A1),-5\r\n");
      expect(csvCell('a "b"')).toBe('"a ""b"""');
    }
  });

  it("write an Excel file", async () => {
    const file = fileOf("./xlsx");
    const esm = (await import(pathToFileURL(file("import")).href)) as typeof import("./xlsx");
    const cjs = createRequire(import.meta.url)(file("require")) as typeof import("./xlsx");
    for (const { createXlsx } of [esm, cjs]) {
      const book = createXlsx();
      await book.sheet("Orders", [{ label: "No." }]).add([[7]]);
      expect((await (await book.finish()).text()).startsWith("PK")).toBe(true);
    }
  });
});
