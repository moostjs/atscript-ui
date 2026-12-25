// @vitest-environment node
import { expect, it } from "vitest";
import {
  refusedPropsOf,
  unnamedReturnsOf,
  unnamedTypesOf,
  vueTypesOf,
  vueWordsOf,
} from "./types-program";

// WHY: what comes from the core is shown by `@atscript/vue-form` too.
it("the docs of what is exported do not speak of Vue", { timeout: 60_000 }, () => {
  expect(vueWordsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("no type of Vue is in a signature", { timeout: 60_000 }, () => {
  expect(vueTypesOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("every type the props and the hooks use can be imported", { timeout: 60_000 }, () => {
  expect(unnamedTypesOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

// WHY: `label={field.label}` did not compile in an app with `exactOptionalPropertyTypes`.
it("every optional prop and option takes `undefined`", { timeout: 60_000 }, () => {
  expect(refusedPropsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

// WHY: `/internal` holds what our packages share, and `/reactivity` what ties a component to the
// core: a name an app sees in the package itself cannot be changed any more.
it("the package itself exports nothing of them", { timeout: 60_000 }, async () => {
  const [index, reactivity, internal] = await Promise.all([
    import("../index"),
    import("../reactivity"),
    import("../internal"),
  ]);
  const own = Object.keys(index);
  expect(Object.keys(internal).filter((name) => own.includes(name))).toEqual([]);
  // `useTracked` of a function is for apps too.
  expect(Object.keys(reactivity).filter((name) => own.includes(name))).toEqual(["useTracked"]);
});

it("what a hook returns has a name", { timeout: 60_000 }, () => {
  expect(unnamedReturnsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});
