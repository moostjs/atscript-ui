import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { globSync } from "tinyglobby";
import ts from "typescript";
import { createGenerator } from "unocss";
import { describe, expect, it } from "vitest";
import { AS_CLASS_RE } from "../kebab";
import { createAsBaseUnoConfig } from "../preset";

/**
 * Published component templates style through `as-*` / `i-as-*` classes only.
 *
 * The class extractor (`scripts/extract-component-classes.ts`) safelists only
 * those for the consumer's UnoCSS, which expands the shortcuts and never scans
 * `node_modules`. A raw utility in a template (`sr-only`, `cursor-pointer`)
 * therefore never reaches the consumer's CSS on the documented setup: the
 * element renders unstyled. Give it an `as-*` shortcut in `src/shortcuts/`.
 *
 * Any other token must compile to no CSS under the atscript-ui preset: a
 * marker that the shortcuts select on (`group` for `group-*:` variants, state
 * classes such as `error` / `required` for `[&.error]:`). A marker has to sit
 * on the element itself, and needs no safelist.
 *
 * Scanned: every static `class="…"` and the class positions of every
 * `:class` / `v-bind:class` binding in the root `<template>` of each
 * `src/components/**` file of every published `vue-*` package. Values a
 * binding computes in `<script>` are not seen.
 */

const uno = await createGenerator(createAsBaseUnoConfig());
const emitsCss = async (token: string) => Boolean(await uno.parseToken(token));

const PACKAGES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

interface ClassToken {
  /** `<package>/src/components/…:<line>` */
  at: string;
  token: string;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Class names in the class positions of a `:class` expression. */
function boundClassTokens(expr: string): string[] {
  const file = ts.createSourceFile("class.ts", `(${expr})`, ts.ScriptTarget.Latest, false);
  const stmt = file.statements[0];
  if (!stmt || !ts.isExpressionStatement(stmt)) throw new Error(`unparsable :class "${expr}"`);
  const out: string[] = [];
  collect(stmt.expression, out);
  return out;
}

function collect(node: ts.Node, out: string[]): void {
  if (ts.isParenthesizedExpression(node)) {
    collect(node.expression, out);
  } else if (ts.isStringLiteralLike(node)) {
    out.push(...words(node.text));
  } else if (ts.isTemplateExpression(node)) {
    // A word glued to a `${…}` is a fragment of a dynamic class — skip it.
    const parts = [node.head.text, ...node.templateSpans.map((span) => span.literal.text)];
    out.push(...words(parts.join("\0")).filter((word) => !word.includes("\0")));
  } else if (ts.isArrayLiteralExpression(node)) {
    for (const el of node.elements) collect(el, out);
  } else if (ts.isObjectLiteralExpression(node)) {
    // Keys are the classes; values are conditions. Computed keys are dynamic.
    for (const { name } of node.properties) {
      if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name)))
        out.push(...words(name.text));
    }
  } else if (ts.isConditionalExpression(node)) {
    collect(node.whenTrue, out);
    collect(node.whenFalse, out);
  } else if (ts.isBinaryExpression(node)) {
    // `on && 'x'` yields its right side, `a || b` / `a ?? b` either side;
    // comparison operands (`mode === 'asc'`) are values, not classes.
    const op = node.operatorToken.kind;
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) collect(node.right, out);
    else if (op === ts.SyntaxKind.BarBarToken || op === ts.SyntaxKind.QuestionQuestionToken) {
      collect(node.left, out);
      collect(node.right, out);
    }
  }
  // Identifiers, member access, calls: computed at run time, not checked.
}

const ROOT_TEMPLATE_RE = /^<template(?:\s[^>]*)?>([\s\S]*?)^<\/template>/m;
const CLASS_ATTR_RE = /\s(:|v-bind:)?class\s*=\s*(?:"([^"]*)"|'([^']*)')/g;

/** Every class token the root `<template>` of an SFC names, with its line. */
function templateClassTokens(sfc: string): Array<{ line: number; token: string }> {
  const m = ROOT_TEMPLATE_RE.exec(sfc);
  if (!m) return [];
  const start = m.index + m[0].indexOf(">") + 1;
  // Blank out comments, keeping offsets (and so line numbers) intact.
  const body = m[1].replace(/<!--[\s\S]*?-->/g, (c) => c.replace(/[^\n]/g, " "));
  const out: Array<{ line: number; token: string }> = [];
  for (const attr of body.matchAll(CLASS_ATTR_RE)) {
    const value = attr[2] ?? attr[3];
    const line = sfc.slice(0, start + attr.index + 1).split("\n").length;
    const tokens = attr[1] ? boundClassTokens(value) : words(value);
    for (const token of tokens) out.push({ line, token });
  }
  return out;
}

const publishedVuePackages = globSync("vue-*/package.json", { cwd: PACKAGES_DIR })
  .filter((p) => !JSON.parse(fs.readFileSync(path.join(PACKAGES_DIR, p), "utf8")).private)
  .map((p) => path.dirname(p))
  .toSorted();

function scan(pkg: string): ClassToken[] {
  const files = globSync("src/components/**/*.vue", { cwd: path.join(PACKAGES_DIR, pkg) });
  return files
    .toSorted()
    .flatMap((file) =>
      templateClassTokens(fs.readFileSync(path.join(PACKAGES_DIR, pkg, file), "utf8")).map(
        ({ line, token }) => ({ at: `${pkg}/${file}:${line}`, token }),
      ),
    );
}

describe("published component templates name no raw utility class", () => {
  const byPkg = new Map(publishedVuePackages.map((pkg) => [pkg, scan(pkg)]));
  const all = [...byPkg.values()].flat();

  it("scans the class literals of every published vue-* package", () => {
    expect(publishedVuePackages.length).toBeGreaterThan(0);
    for (const [pkg, tokens] of byPkg) {
      expect(tokens.length, `${pkg}: no class literals found`).toBeGreaterThan(0);
    }
  });

  it("every non-as-* class compiles to no CSS (a marker)", async () => {
    const raw: string[] = [];
    for (const { at, token } of all) {
      if (!AS_CLASS_RE.test(token) && (await emitsCss(token))) raw.push(`${at} ${token}`);
    }
    expect(raw).toEqual([]);
  });
});

describe("class literal scanner", () => {
  it("tells a utility from a marker", async () => {
    expect(await emitsCss("sr-only")).toBe(true);
    expect(await emitsCss("cursor-pointer")).toBe(true);
    expect(await emitsCss("group")).toBe(false);
    expect(await emitsCss("error")).toBe(false);
  });

  it("reads the class positions of a binding, not the values it compares", () => {
    expect(boundClassTokens("{ 'as-a': mode === 'asc', active: on, [dyn]: true }")).toEqual([
      "as-a",
      "active",
    ]);
    expect(boundClassTokens("open ? 'as-a' : 'sr-only'")).toEqual(["as-a", "sr-only"]);
    expect(boundClassTokens("[on && 'as-b flex', x || 'as-c', $attrs.class as string]")).toEqual([
      "as-b",
      "flex",
      "as-c",
    ]);
    expect(boundClassTokens("(dir.get(v) ?? 'asc') === 'desc'")).toEqual([]);
  });

  it("skips the fragments of a dynamic class in a template literal", () => {
    expect(boundClassTokens("`${prefix}-menu`")).toEqual([]);
    expect(boundClassTokens("`as-action-${align ?? 'left'}`")).toEqual([]);
    expect(boundClassTokens("`as-a ${x} pt-2`")).toEqual(["as-a", "pt-2"]);
  });

  it("reads static and bound classes of the root template, comments aside", () => {
    const sfc = [
      "<script setup lang=\"ts\">const c = 'as-x'</script>",
      "<template>",
      '  <div class="as-a sr-only">',
      '    <!-- <b class="flex" /> -->',
      "    <template #slot><i :class=\"on ? 'as-b' : 'grow'\" /></template>",
      "  </div>",
      "</template>",
    ].join("\n");
    expect(templateClassTokens(sfc)).toEqual([
      { line: 3, token: "as-a" },
      { line: 3, token: "sr-only" },
      { line: 5, token: "as-b" },
      { line: 5, token: "grow" },
    ]);
  });
});
