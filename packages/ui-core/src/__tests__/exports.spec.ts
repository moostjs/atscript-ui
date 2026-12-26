import { globSync, readFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const packages = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The components of a package with a subpath of their own: `as-table` is `AsTable`. */
const componentsOf = (name: string) =>
  globSync("src/components/{,defaults/}as-*.{vue,tsx}", { cwd: join(packages, name) }).map(
    (file) => ({
      text: readFileSync(join(packages, name, file), "utf8"),
      name: basename(file)
        .replace(/\.\w+$/, "")
        .replace(/(?:^|-)(\w)/g, (_, letter: string) => letter.toUpperCase()),
    }),
  );

const read = (...path: string[]) => readFileSync(join(packages, ...path), "utf8");

describe("the components of a package", () => {
  it.each(["vue-form", "vue-table", "vue-wf", "vue-aooth"])(
    "all come from the root of %s",
    (pkg) => {
      const root = read(pkg, "src/index.ts");
      const components = componentsOf(pkg).map(({ name }) => name);
      expect(components.length).toBeGreaterThan(1);
      const missing = components.filter((name) => !new RegExp(`\\b${name}\\b`).test(root));
      // By their subpaths alone: with them every app that has a table would load all of vue-form,
      // and a dialog that few open.
      expect(missing).toEqual(pkg === "vue-table" ? ["AsActionFormDialog", "AsExportDialog"] : []);
    },
  );

  it.each(["react-form", "react-table", "react-wf", "react-aooth"])(
    "are all that a subpath of %s has, but types",
    (pkg) => {
      const components = componentsOf(pkg);
      expect(components.length).toBeGreaterThan(1);
      const others = components.flatMap(({ name, text }) =>
        [...text.matchAll(/^export (?:async )?(?:function|const|class|let) (\w+)/gm)]
          .map((match) => match[1])
          .filter((exported) => exported !== name),
      );
      expect(others).toEqual([]);
    },
  );
});
