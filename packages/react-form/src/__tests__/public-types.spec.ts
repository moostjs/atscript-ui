// @vitest-environment node
import { expect, it } from "vitest";
import { unnamedTypesOf, vueWordsOf } from "./types-program";

// WHY: what comes from the core is shown by `@atscript/vue-form` too.
it("the docs of what is exported do not speak of Vue", { timeout: 60_000 }, () => {
  expect(vueWordsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("every type the props and the hooks use can be imported", { timeout: 60_000 }, () => {
  expect(unnamedTypesOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});
