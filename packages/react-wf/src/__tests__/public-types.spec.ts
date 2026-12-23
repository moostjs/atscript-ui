// @vitest-environment node
import { expect, it } from "vitest";
import {
  exactTypesOf,
  refusedPropsOf,
  unnamedReturnsOf,
  unnamedTypesOf,
  vueTypesOf,
  vueWordsOf,
} from "../../../react-form/src/__tests__/types-program";

// WHY: `initialToken={params.token}` did not compile in an app with `exactOptionalPropertyTypes`.
it("an optional prop takes `undefined`", { timeout: 60_000 }, () => {
  const { Control, ...types } = exactTypesOf(new URL("./exact-optional.types.ts", import.meta.url));
  expect(Control).toBe('"a"');
  expect(Object.entries(types).filter(([, refused]) => refused !== "never")).toEqual([]);
});

// WHY: the option types come from the core, which `@atscript/vue-wf` shows too.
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

it("every optional prop and option takes `undefined`", { timeout: 60_000 }, () => {
  expect(refusedPropsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("what a hook returns has a name", { timeout: 60_000 }, () => {
  const form = new URL("../../../react-form/src/index.ts", import.meta.url);
  expect(unnamedReturnsOf(new URL("../index.ts", import.meta.url), [form])).toEqual([]);
});
