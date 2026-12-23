// @vitest-environment node
import { expect, it } from "vitest";
import {
  refusedPropsOf,
  unnamedReturnsOf,
  unnamedTypesOf,
  vueTypesOf,
  vueWordsOf,
} from "../../../react-form/src/__tests__/types-program";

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
it("every hook returns a type with a name", { timeout: 60_000 }, () => {
  const form = new URL("../../../react-form/src/index.ts", import.meta.url);
  expect(unnamedReturnsOf(new URL("../index.ts", import.meta.url), [form])).toEqual([]);
});
