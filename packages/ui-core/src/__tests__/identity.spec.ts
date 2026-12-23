// @vitest-environment node
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";

type Reactivity = typeof import("../reactivity");

/**
 * Two copies of Vue's reactivity do not see each other, and nothing reports it:
 * the built core must share the copy every Vue package runs on.
 */
const vuePackages = ["vue-form", "vue-table", "vue-wf", "vue-aooth"];
const reactPackages = ["react-form", "react-wf", "react-aooth"];

describe.each([...vuePackages, ...reactPackages])("one reactivity with %s", (pkg) => {
  const requireFrom = createRequire(new URL(`../../../${pkg}/package.json`, import.meta.url));
  const vue = requireFrom("vue") as Reactivity;

  it.each([
    ["ESM", () => import(new URL("../../dist/reactivity.mjs", import.meta.url).href)],
    ["CJS", () => requireFrom("../ui-core/dist/reactivity.cjs")],
  ])("%s build", async (_, load) => {
    const core = (await load()) as Reactivity;
    for (const [a, b] of [
      [core, vue],
      [vue, core],
    ]) {
      const source = a.ref(1);
      const double = b.computed(() => source.value * 2);
      const seen: number[] = [];
      const stop = b.watch(source, (v) => seen.push(v), { flush: "sync" });
      expect(double.value).toBe(2);
      source.value = 2;
      expect(double.value).toBe(4);
      expect(seen).toEqual([2]);
      stop();
    }
  });
});
