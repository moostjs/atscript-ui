import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { globSync } from "tinyglobby";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * `require("@atscript/ui-styles")` gets ES modules such as `@unocss/preset-icons` as namespaces:
 * the build reads `.default` of its own wrapper around one, which is the namespace and not the
 * default export. Import what they export by its name.
 */

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The packages a module imports a default export from, as a value. */
function defaultImports(file: string): string[] {
  const source = ts.createSourceFile(file, readFileSync(file, "utf8"), ts.ScriptTarget.Latest);
  return source.statements.flatMap((node) => {
    if (!ts.isImportDeclaration(node) || !ts.isStringLiteral(node.moduleSpecifier)) return [];
    const { importClause: clause, moduleSpecifier } = node;
    const isPackage = !/^(?:\.|node:)/u.test(moduleSpecifier.text);
    return isPackage && clause?.name && !clause.isTypeOnly ? [moduleSpecifier.text] : [];
  });
}

describe("the CommonJS build", () => {
  const files = globSync("**/*.ts", { cwd: src, ignore: "__tests__/**", absolute: true });

  it("imports nothing from a package by default", () => {
    expect(files.length).toBeGreaterThan(5);
    expect(files.flatMap(defaultImports)).toEqual([]);
  });
});
