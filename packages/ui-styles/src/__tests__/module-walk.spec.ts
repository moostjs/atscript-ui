import { describe, expect, it } from "vitest";
import { modulesOf, readModule, type ModuleLinks } from "../../scripts/module-walk";

/** Which files a component needs, by their code. A name that is not in `files` is a package. */
async function reach(files: Record<string, string | null>, missed: Record<string, string[]> = {}) {
  const modules = new Map<string, ModuleLinks>();
  for (const [id, code] of Object.entries(files)) {
    const links = await readModule(code, missed[id] ?? [], async (source) =>
      source.slice(2) in files ? source.slice(2) : undefined,
    );
    modules.set(id, links);
  }
  return [...modulesOf("app", modules, () => false)].filter((id) => id !== "app").toSorted();
}

const PARTS = {
  list: `export { default as A } from "./a"; export { default as B } from "./b";
    export type { T } from "./types"; export { useC } from "./c";`,
  a: `export default 1`,
  b: `import "./deep"; export default 2`,
  c: `export const useC = () => {}; export const useD = 1`,
  deep: `export {}`,
  types: `export type T = string`,
};
const ALL = ["a", "b", "c", "deep", "list"];

describe("the modules a component needs", () => {
  it.each([
    ["a named import", `import { A } from "./list"`, ["a", "list"]],
    ["a renamed import", `import { A as Own } from "./list"`, ["a", "list"]],
    ["two of them", `import { A, useC } from "./list"`, ["a", "c", "list"]],
    ["with a type beside it", `import { useC, type T } from "./list"`, ["c", "list"]],
    ["types alone", `import type { T, A } from "./list"`, []],
    ["what another file brings with it", `import { B } from "./list"`, ["b", "deep", "list"]],
    ["a file by its own path", `import B from "./b"`, ["b", "deep"]],
    ["a dynamic import of a file", `const load = () => import("./b")`, ["b", "deep"]],
  ])("of a list, %s: only that", async (_, app, needed) => {
    expect(await reach({ ...PARTS, app })).toEqual(needed);
  });

  it.each([
    ["import *", `import * as all from "./list"`],
    ["an import for what it does", `import "./list"`],
    ["a dynamic import", `const all = async () => { const { A } = await import("./list"); }`],
    ["export *", `export * from "./list"`],
    ["export * as", `export * as all from "./list"`],
    ["a name it does not have", `import { Z } from "./list"`],
    ["a default it does not have", `import all from "./list"`],
  ])("of a list, %s: all of it", async (_, app) => {
    expect(await reach({ ...PARTS, app })).toEqual(ALL);
  });

  it("goes through a list of lists by name, also with another name there", async () => {
    const outer = `export * from "./list"; export { A as First } from "./list";`;
    const app = (name: string) =>
      reach({ ...PARTS, outer, app: `import { ${name} } from "./outer"` });
    expect(await app("First")).toEqual(["a", "list", "outer"]);
    expect(await app("B")).toEqual(["b", "deep", "list", "outer"]);
    expect(await app("Z")).toEqual([...ALL, "outer"]);
  });

  it("a file that also does something of its own is no list", async () => {
    const app = `import { A } from "./list"`;
    const list = `${PARTS.list} register();`;
    expect(await reach({ ...PARTS, list, app })).toEqual(ALL);
    const own = `import { default as B } from "./b"; export { B }; export { default as A } from "./a"`;
    expect(await reach({ ...PARTS, list: own, app })).toEqual(["a", "b", "deep", "list"]);
  });

  it("what cannot be read counts with all that the bundler found in it", async () => {
    const app = `import { A } from "./list"`;
    const missed = { list: ["a", "b"] };
    for (const list of [null, `export { default as A from`]) {
      expect(await reach({ ...PARTS, list, app }, missed)).toEqual(["a", "b", "deep", "list"]);
    }
    // The bundler has found one more than the code says.
    const list = `export { default as A } from "./a"`;
    expect(await reach({ ...PARTS, list, app }, missed)).toEqual(["a", "b", "deep", "list"]);
  });
});
