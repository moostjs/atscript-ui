// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import ts from "typescript";
import { expect, it } from "vitest";
import {
  refusedPropsOf,
  unnamedTypesOf,
  vueTypesOf,
  vueWordsOf,
} from "../../../react-form/src/__tests__/types-program";

const index = readFileSync(new URL("../hooks/index.ts", import.meta.url), "utf8");

// WHY: what comes from the core is shown by `@atscript/vue-table` too.
it("the docs of what is exported do not speak of Vue", { timeout: 60_000 }, () => {
  expect(vueWordsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("no type of Vue is in a signature", { timeout: 60_000 }, () => {
  expect(vueTypesOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("every type the props and the hooks use can be imported", { timeout: 60_000 }, () => {
  const form = new URL("../../../react-form/src/index.ts", import.meta.url);
  expect(unnamedTypesOf(new URL("../index.ts", import.meta.url), [form])).toEqual([]);
});

// WHY: `label={field.label}` did not compile in an app with `exactOptionalPropertyTypes`.
it("every optional prop and option takes `undefined`", { timeout: 60_000 }, () => {
  expect(refusedPropsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

// WHY: a type that is worked out shows what the core is made of, and changes with it.
it("every exported hook names what it returns", () => {
  const folder = new URL("../hooks/", import.meta.url);
  const unnamed = readdirSync(folder).flatMap((file) => {
    const text = readFileSync(new URL(file, folder), "utf8");
    const { statements } = ts.createSourceFile(file, text, ts.ScriptTarget.Latest);
    return statements
      .filter(ts.isFunctionDeclaration)
      .filter((node) => node.modifiers?.length && !node.type && /^use[A-Z]/.test(node.name!.text))
      .map((node) => node.name!.text);
  });
  // Not in `index.ts`.
  expect(unnamed.filter((name) => index.includes(` ${name},`))).toEqual([]);
});
