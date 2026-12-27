import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vue from "@vitejs/plugin-vue";
import { rolldown, type Plugin } from "rolldown";
import { globSync } from "tinyglobby";
import { beforeAll, describe, expect, it } from "vitest";
import { componentClasses, getComponentClasses } from "../generated/component-classes";

/**
 * The generated lists against what a bundler puts into an app: for each public component of Vue and
 * React the code it really brings, with the parts that load late. All class names in it have to be
 * in its list, or an app that names this component alone shows it without styles.
 */

/** In the code, but never shown there. */
const NEVER_SHOWN: Record<string, readonly string[]> = {
  // The table to pick from in React is a whole `<AsTableRoot>` without these (`CONTROLS`).
  "as-filter-dialog": ["as-confirm-dialog", "as-action-form-dialog", "as-preset-dialog"],
  "as-ref-picker": ["as-confirm-dialog", "as-action-form-dialog", "as-preset-dialog"],
  "as-value-help-dialog": ["as-confirm-dialog", "as-action-form-dialog", "as-preset-dialog"],
  // The class of a shell that is given none; these two give it one.
  "as-decimal": ["as-input"],
  "as-number": ["as-input"],
};

const PACKAGES_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const known = new Set(Object.values(componentClasses).flat());

/** The packages as an app has them, but from their sources. */
const sources: Plugin = {
  name: "sources",
  resolveId(source) {
    const [, dir, entry = "index"] =
      /^@atscript\/((?:vue|react)-\w+)(?:\/([\w-]+))?$/.exec(source) ?? [];
    if (!dir) return undefined;
    const base = path.join(PACKAGES_DIR, dir, "src");
    const places = [entry, `components/${entry}`, `components/defaults/${entry}`];
    return places
      .flatMap((place) => [".ts", ".tsx", ".vue"].map((end) => path.join(base, place + end)))
      .find((file) => fs.existsSync(file));
  },
};

/** Without the comments of the templates. */
const VUE = vue({ template: { compilerOptions: { comments: false } } }) as Plugin;

/** Imports, comments and the names Vue gives its components. A name after a dot is asked for (`.as-field`). */
const NO_CLASSES = /^import .*|^\/\/.*|__name: "[\w-]+"/gm;

/** The names in the built code of each public component, with that of the parts that load late. */
async function namesByComponent(framework: "vue" | "react"): Promise<Map<string, Set<string>>> {
  const end = framework === "vue" ? "vue" : "tsx";
  const files = globSync(
    `${framework}-{form,table,wf,aooth}/src/components/{*,defaults/*}.${end}`,
    {
      cwd: PACKAGES_DIR,
      absolute: true,
    },
  ).filter((file) => path.basename(file, `.${end}`) in componentClasses);
  const names = new Map<string, Set<string>>();
  for (const file of files) {
    const build = await rolldown({
      input: file,
      external: (id) => !/^[./\0]/.test(id) && !/^@atscript\/(vue|react)-/.test(id),
      plugins: [sources, ...(framework === "vue" ? [VUE] : [])],
      // `memo(…)` of a component that nothing here shows would stay.
      treeshake: { moduleSideEffects: false, manualPureFunctions: ["memo"] },
      logLevel: "silent",
    });
    const { output } = await build.generate({ comments: false });
    await build.close();
    const code = output
      .map((one) => (one.type === "chunk" ? one.code.replace(NO_CLASSES, "") : ""))
      .join("\n");
    names.set(
      path.basename(file, `.${end}`),
      new Set(code.match(/(?<![\w.-])(?:i-)?as-[a-z][\w-]*/g)),
    );
  }
  return names;
}

describe.each(["vue", "react"] as const)("%s components", (framework) => {
  let names: Map<string, Set<string>>;
  beforeAll(async () => {
    names = await namesByComponent(framework);
  }, 60_000);

  it("a component has the styles of all that it brings into an app", () => {
    expect(names.size).toBeGreaterThan(40);
    const missing: Record<string, string[]> = {};
    for (const [name, own] of names) {
      const listed = new Set(getComponentClasses([name, ...(NEVER_SHOWN[name] ?? [])]));
      const left = [...own].filter((word) => known.has(word) && !listed.has(word));
      if (left.length > 0) missing[name] = left;
    }
    expect(missing).toEqual({});
  });
});
