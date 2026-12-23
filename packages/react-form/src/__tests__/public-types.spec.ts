// @vitest-environment node
import { expect, it } from "vitest";
import { refusedPropsOf, unnamedTypesOf, vueTypesOf, vueWordsOf } from "./types-program";

// WHY: what comes from the core is shown by `@atscript/vue-form` too.
it("the docs of what is exported do not speak of Vue", { timeout: 60_000 }, () => {
  expect(vueWordsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

it("no type of Vue is in a signature", { timeout: 60_000 }, () => {
  // Positions are opaque, and `useTracked` is there to read the core's state.
  const allowed = ["AsFieldPosition", "FieldScope", "Flag", "useTracked"];
  expect(vueTypesOf(new URL("../index.ts", import.meta.url), allowed)).toEqual([]);
});

it("every type the props and the hooks use can be imported", { timeout: 60_000 }, () => {
  expect(unnamedTypesOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});

// WHY: `label={field.label}` did not compile in an app with `exactOptionalPropertyTypes`.
it("every optional prop and option takes `undefined`", { timeout: 60_000 }, () => {
  expect(refusedPropsOf(new URL("../index.ts", import.meta.url))).toEqual([]);
});
