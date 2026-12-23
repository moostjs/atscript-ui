import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { globSync } from "tinyglobby";
import ts from "typescript";
import { createGenerator } from "unocss";
import { expect, it } from "vitest";
import { componentClasses } from "../generated/component-classes";
import { AS_CLASS_RE } from "../kebab";
import { createAsBaseUnoConfig } from "../preset";

/**
 * The React components use the class names of the Vue ones, so one stylesheet fits both: a name
 * the Vue components do not have is a mistake. What makes CSS has to be in the generated list, or
 * an app's CSS misses it; so any other word is a marker (`error`), not a utility.
 */

const PACKAGES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");

const read = (file: string) => fs.readFileSync(path.join(PACKAGES_DIR, file), "utf8");
const vueComponents = globSync("vue-*/src/components/**/*.vue", { cwd: PACKAGES_DIR })
  .map(read)
  .join("\n");
const files = globSync("react-*/src/components/**/*.tsx", {
  cwd: PACKAGES_DIR,
  // An app: it may use utilities.
  ignore: "react-demo/**",
}).toSorted();

/** The words of the string literals in `className` / `fieldClass` attributes and `cx()` calls. */
function classNames(file: string): { at: string; name: string }[] {
  const source = ts.createSourceFile(
    file,
    read(file),
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: { at: string; name: string }[] = [];
  function visit(node: ts.Node, inClasses: boolean) {
    let inside = inClasses;
    if (ts.isJsxAttribute(node)) inside = /^(className|fieldClass)$/.test(node.name.getText());
    else if (ts.isCallExpression(node)) inside = node.expression.getText() === "cx";
    else if (inside && ts.isBinaryExpression(node)) {
      // `on && "x"`: what it compares is no class.
      if (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken) {
        visit(node.right, true);
        return;
      }
      inside = false;
    } else if (inside && ts.isConditionalExpression(node)) {
      visit(node.whenTrue, true);
      visit(node.whenFalse, true);
      return;
    }
    if (ts.isStringLiteral(node) && (inside || /^(i-)?as-/.test(node.text))) {
      const line = source.getLineAndCharacterOfPosition(node.pos).line + 1;
      // An import is a path, not a class.
      if (!ts.isImportDeclaration(node.parent)) {
        for (const name of node.text.split(/\s+/).filter(Boolean)) {
          found.push({ at: `${file}:${line}`, name });
        }
      }
    }
    ts.forEachChild(node, (child) => visit(child, inside));
  }
  visit(source, false);
  return found;
}

it("React components name the classes of the Vue ones, all of which an app's CSS has", async () => {
  const uno = await createGenerator(createAsBaseUnoConfig());
  const known = new Set(Object.values(componentClasses).flat());
  const names = files.flatMap(classNames);
  expect(names.length).toBeGreaterThan(100);
  const wrong: string[] = [];
  for (const { at, name } of names) {
    // The generated list has those the Vue components take from a `.ts` file or put together.
    const inVue = !AS_CLASS_RE.test(name) || vueComponents.includes(name) || known.has(name);
    const styled = known.has(name) || !(await uno.parseToken(name));
    if (!inVue || !styled) wrong.push(`${at} ${name}`);
  }
  expect(wrong).toEqual([]);
});
