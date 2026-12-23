// @vitest-environment node
import { expect, it } from "vitest";
import { unnamedTypesOf, vueWordsOf } from "../../../react-form/src/__tests__/types-program";

// WHY: what comes from the core is shown by `@atscript/vue-table` too.
it("the docs of what is exported do not speak of Vue", { timeout: 60_000 }, () => {
  expect(vueWordsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("every type the props and the hooks use can be imported", { timeout: 60_000 }, () => {
  const form = new URL("../../../react-form/src/index.ts", import.meta.url);
  expect(unnamedTypesOf(new URL("../index.ts", import.meta.url), [form])).toEqual([]);
});
