/**
 * Generates packages/ui-styles/src/generated/component-classes.ts.
 *
 * Pipeline:
 *   1. Discover public components across vue-form, vue-table, vue-wf
 *      (root + defaults; internal/ are reachable but not keys).
 *   2. Build a module graph via rolldown's experimental scan().
 *   3. For each public entry, walk the graph to collect every reachable
 *      .vue file, concatenate their source, run UnoCSS, capture matched
 *      classes. The walk stops at any edge (static or dynamic) that lands
 *      in ANOTHER tracked public component: that component is recorded in
 *      componentCompanions instead of folding its classes into the parent,
 *      so the runtime extractor can veto it per `excludeComponents`.
 *      Of a file that only re-exports others (the list of all defaults) the
 *      names that are taken count, not the whole list.
 *      Modules without their own entry (internal components, composables)
 *      keep folding into the parent.
 *   4. Parse each helper at <pkg>/src/composables/create-*.ts to derive
 *      helperAliases (Decision 17).
 *   5. Emit a deterministic, LF-newline file with the AsComponentName union,
 *      four maps, and two helpers.
 *
 * Run via: pnpm --filter @atscript/ui-styles run extract-classes
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import vue from "@vitejs/plugin-vue";
import type { Plugin } from "rolldown";
import { scan } from "rolldown/experimental";
import { globSync } from "tinyglobby";
import { createGenerator } from "unocss";

import { AS_CLASS_RE, kebabize } from "../src/kebab";
import { createAsBaseUnoConfig } from "../src/preset";
import { modulesOf, readModule, type ModuleLinks } from "./module-walk";

const PKG_KEYS = ["form", "table", "wf", "aooth"] as const;
type PkgKey = (typeof PKG_KEYS)[number];

type Tier = "primary" | "default";

interface ComponentEntry {
  file: string;
  pkg: PkgKey;
  tier: Tier;
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, "..");
const REPO_PACKAGES = path.resolve(PKG_ROOT, "..");

const PKG_DIRS: Record<PkgKey, string> = {
  form: path.join(REPO_PACKAGES, "vue-form"),
  table: path.join(REPO_PACKAGES, "vue-table"),
  wf: path.join(REPO_PACKAGES, "vue-wf"),
  aooth: path.join(REPO_PACKAGES, "vue-aooth"),
};

const cmpEn = (a: string, b: string) => a.localeCompare(b, "en");
const stripQueryParams = (id: string) => {
  const idx = id.indexOf("?");
  return idx >= 0 ? id.slice(0, idx) : id;
};
const ASSET_RE =
  /\.(css|scss|less|styl|png|jpe?g|gif|svg|webp|ico|woff2?|ttf|eot|mp[34]|webm|ogg|pdf)(\?.*)?$/;

async function main() {
  // 1. Discover components --------------------------------------------------

  const entries: Record<string, ComponentEntry> = {};
  let internalCount = 0;

  for (const pkg of PKG_KEYS) {
    const root = PKG_DIRS[pkg];
    const tieredGlobs: Array<{ glob: string; tier: Tier }> = [
      { glob: "src/components/*.vue", tier: "primary" },
      { glob: "src/components/defaults/*.vue", tier: "default" },
    ];
    for (const { glob, tier } of tieredGlobs) {
      const files = globSync(glob, { cwd: root, absolute: true }).toSorted(cmpEn);
      for (const file of files) {
        const name = path.basename(file, ".vue");
        if (entries[name]) {
          throw new Error(
            `[extract-classes] Naming collision for "${name}": ${entries[name].file} vs ${file}`,
          );
        }
        entries[name] = { file, pkg, tier };
      }
    }
    internalCount += globSync("src/components/internal/*.vue", {
      cwd: root,
      absolute: true,
    }).length;
  }

  const publicNames = Object.keys(entries).toSorted(cmpEn);

  const counts: Record<PkgKey, number> = { form: 0, table: 0, wf: 0, aooth: 0 };
  for (const n of publicNames) counts[entries[n].pkg]++;
  console.log(
    `[extract-classes] Discovered ${publicNames.length} public components (` +
      PKG_KEYS.map((k) => `${k}=${counts[k]}`).join(", ") +
      `) and ${internalCount} internal components.`,
  );

  // 2. Build module graph ---------------------------------------------------

  const moduleGraph = new Map<string, ModuleLinks>();
  const entryIdMap = new Map<string, string>();

  const stubAssetsPlugin: Plugin = {
    name: "stub-assets",
    resolveId(source) {
      if (ASSET_RE.test(source)) {
        return { id: `\0stub:${source}`, external: true };
      }
    },
  };

  // To the sources of our packages, not to their dist: the companions are known by source file.
  // The `paths` of the tsconfig say the same, but rolldown does not ask them for a `.vue` file.
  const sourcesPlugin: Plugin = {
    name: "sources",
    resolveId(source) {
      const [, dir, entry = "index"] = /^@atscript\/(vue-\w+)(?:\/([\w-]+))?$/.exec(source) ?? [];
      const file = dir && path.join(REPO_PACKAGES, dir, "src", `${entry}.ts`);
      return file && fs.existsSync(file) ? file : undefined;
    },
  };

  const collectModuleGraphPlugin: Plugin = {
    name: "collect-module-graph",
    async moduleParsed(info) {
      const imported = [...info.importedIds, ...info.dynamicallyImportedIds];
      const links = await readModule(info.code, imported, async (source) => {
        const found = await this.resolve(source, info.id);
        return found && !found.external ? found.id : undefined;
      });
      moduleGraph.set(info.id, links);
      if (info.isEntry) {
        const cleanPath = stripQueryParams(info.id);
        for (const name of publicNames) {
          if (cleanPath === entries[name].file) {
            entryIdMap.set(name, info.id);
            break;
          }
        }
      }
    },
  };

  // rolldown's package.json doesn't expose types for `./experimental`, so
  // `scan()` resolves to `void` at the type level. `await` recursively
  // unwraps thenables, so a single `await` is sufficient regardless of
  // whether scan returns Promise<void> or Promise<Promise<void>>.
  const runScan = scan as (opts: unknown) => Promise<unknown>;
  await runScan({
    input: Object.fromEntries(publicNames.map((n) => [n, entries[n].file])),
    external: [
      "vue",
      "vue-router",
      "reka-ui",
      "@vueuse/core",
      "@atscript/ui",
      /^@atscript\/ui-core\//,
      "@atscript/ui-fns",
      "@atscript/ui-table",
      "@atscript/typescript",
      "@atscript/core",
      "vunor",
      /^vunor\//,
      "unocss",
      "defu",
      /^node:/,
    ],
    plugins: [stubAssetsPlugin, sourcesPlugin, vue(), collectModuleGraphPlugin],
  });

  console.log(
    `[extract-classes] Module graph: ${moduleGraph.size} modules, ${entryIdMap.size} entries resolved.`,
  );

  for (const name of publicNames) {
    if (!entryIdMap.has(name)) {
      console.warn(`[extract-classes] WARNING: ${name} was not resolved as an entry`);
    }
  }

  // 3. Walk per entry to find reachable source files -----------------------
  //
  // Walk `.ts` as well as `.vue` — DO NOT narrow to .vue. Composables
  // (e.g. `use-column-header-drag-resize.ts`) return class-name strings
  // from helper functions, so the literal never appears in the .vue file
  // and would be missed by a .vue-only walk.

  const SOURCE_EXT_RE = /\.(vue|ts|tsx|mts|cts)$/;
  const TEST_SUFFIX_RE = /\.(spec|test|d)\.(ts|tsx|mts|cts)$/;

  const fileToName = new Map<string, string>();
  for (const name of publicNames) fileToName.set(entries[name].file, name);

  function collectSourceFiles(
    name: string,
    entryId: string,
  ): { sourceFiles: Set<string>; companions: Set<string> } {
    const sourceFiles = new Set<string>();
    const companions = new Set<string>();

    // Boundary: another tracked public component. Record it as a companion
    // and do not traverse into it — its classes live under its own entry
    // and are re-attached at runtime via componentCompanions, where each
    // companion is independently veto-able by `excludeComponents`.
    const ownerOf = (id: string) => {
      const owner = fileToName.get(stripQueryParams(id));
      return owner === name ? undefined : owner;
    };

    for (const id of modulesOf(entryId, moduleGraph, (at) => ownerOf(at) !== undefined)) {
      const owner = ownerOf(id);
      if (owner !== undefined) {
        companions.add(owner);
        continue;
      }
      const cleanId = stripQueryParams(id);
      if (SOURCE_EXT_RE.test(cleanId) && !TEST_SUFFIX_RE.test(cleanId) && !cleanId.includes("\0")) {
        sourceFiles.add(cleanId);
      }
    }

    return { sourceFiles, companions };
  }

  // 4. Run UnoCSS generator → componentClasses -----------------------------

  const { presets, shortcuts } = createAsBaseUnoConfig();
  const uno = await createGenerator({ presets, shortcuts });

  // Internals are typically shared across many entries; cache to avoid
  // re-reading the same file from disk per entry.
  const fileCache = new Map<string, string>();
  const readSourceFile = (f: string) => {
    let s = fileCache.get(f);
    if (s === undefined) {
      s = fs.readFileSync(f, "utf8");
      fileCache.set(f, s);
    }
    return s;
  };

  const componentClasses: Record<string, string[]> = {};
  const componentCompanions: Record<string, string[]> = {};

  // Keep only `as-*` and `i-as-*` matches (AS_CLASS_RE). UnoCSS's default
  // extractor tokenizes the entire source — including JS identifiers and
  // JSDoc comments — and any token that happens to be a valid utility (e.g.
  // `static`, `tab`, `block`, `filter`) gets matched. We don't need raw
  // utilities in the safelist anyway: the consumer's UnoCSS expands
  // shortcuts at generation time, so safelisting `as-foo` automatically
  // pulls in whatever utilities `as-foo` resolves to. Same for `i-as-*`
  // icon classes. `src/__tests__/component-class-literals.spec.ts` keeps
  // raw utilities out of component templates for the same reason.

  // UnoCSS's generator is stateful; concurrent generate() calls on the
  // same instance are not documented as safe. Keep sequential.
  for (const name of publicNames) {
    const entryId = entryIdMap.get(name);
    if (!entryId) {
      componentClasses[name] = [];
      componentCompanions[name] = [];
      continue;
    }
    const { sourceFiles, companions } = collectSourceFiles(name, entryId);
    const code = [...sourceFiles].toSorted(cmpEn).map(readSourceFile).join("\n");
    const { matched } = await uno.generate(code, { preflights: false });
    componentClasses[name] = [...matched].filter((c) => AS_CLASS_RE.test(c)).toSorted(cmpEn);
    componentCompanions[name] = [...companions].toSorted(cmpEn);
  }

  // 5. Helper-alias parsing (Decision 17) ----------------------------------

  const helperAliases: Record<string, string[]> = {};

  const HELPER_IMPORT_RE =
    /import\s*\{\s*([^}]+?)\s*\}\s*from\s*["']\.\.\/components\/defaults["'][;\s]/;
  const VUE_FILE_IMPORT_RE = /from\s*["'](?:\.\.?\/[^"']*)\.vue["']/;
  const PASCAL_AS_RE = /\bAs[A-Z]\w*/g;

  function deriveHelperName(filename: string): string {
    const base = path.basename(filename, ".ts");
    return base.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
  }

  for (const pkg of PKG_KEYS) {
    const helperFiles = globSync("src/composables/create-*.ts", {
      cwd: PKG_DIRS[pkg],
      absolute: true,
    }).toSorted(cmpEn);

    for (const file of helperFiles) {
      const rel = path.relative(REPO_PACKAGES, file);
      const violation = (msg: string) =>
        new Error(`[extract-classes] Decision 17 violation in ${rel}: ${msg}`);

      const src = fs.readFileSync(file, "utf8");

      // Decision 17 governs how helpers wire defaults — it has no opinion on
      // factories that don't reference any default component (e.g. a form-def
      // builder that returns reactive state). Skip files whose body contains
      // zero `As*` identifiers; they're not wiring defaults.
      const m = src.match(HELPER_IMPORT_RE);
      const bodyAfterImports = m ? src.replace(HELPER_IMPORT_RE, "") : src;
      const referenced = new Set(bodyAfterImports.match(PASCAL_AS_RE) ?? []);
      if (referenced.size === 0 && !m) continue;

      if (!m) {
        throw violation('missing canonical `import { ... } from "../components/defaults"` line.');
      }
      if (VUE_FILE_IMPORT_RE.test(src)) {
        throw violation(
          'helpers must import only from "../components/defaults", not from individual .vue files.',
        );
      }

      const importedIds = m[1]
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.split(/\s+as\s+/)[0].trim())
        .filter((s) => /^As[A-Z]\w*$/.test(s));

      if (importedIds.length === 0) {
        throw violation("defaults import contains no As* identifiers.");
      }

      const importedSet = new Set(importedIds);
      // Sanity: every As* identifier referenced in the file body must appear
      // in the canonical import set.
      for (const ref of referenced) {
        if (!importedSet.has(ref)) {
          throw violation(
            `identifier "${ref}" is referenced but not in the canonical defaults import.`,
          );
        }
      }

      helperAliases[deriveHelperName(file)] = importedIds.map(kebabize).toSorted(cmpEn);
    }
  }

  // 6. Emit generated module ------------------------------------------------

  const lines: string[] = [];
  const sortedComponentNames = Object.keys(componentClasses).toSorted(cmpEn);
  lines.push(
    "// GENERATED — DO NOT EDIT BY HAND.",
    "// Run `pnpm --filter @atscript/ui-styles run extract-classes` to regenerate.",
    "",
    'import { expandComponentClasses } from "../companions";',
    "",
    "/**",
    " * Union of every published kebab-case component name, generated from the",
    " * public component set. Powers autocomplete (and typo rejection) on knobs",
    " * like `excludeComponents`.",
    " */",
    "export type AsComponentName =",
  );
  for (let i = 0; i < sortedComponentNames.length; i++) {
    const last = i === sortedComponentNames.length - 1;
    lines.push(`  | ${JSON.stringify(sortedComponentNames[i])}${last ? ";" : ""}`);
  }
  lines.push("", "export const componentClasses: Record<string, readonly string[]> = {");

  for (const name of sortedComponentNames) {
    const list = componentClasses[name];
    if (list.length === 0) {
      lines.push(`  ${JSON.stringify(name)}: [],`);
    } else {
      lines.push(`  ${JSON.stringify(name)}: [`);
      for (const cls of list) lines.push(`    ${JSON.stringify(cls)},`);
      lines.push("  ],");
    }
  }

  lines.push("};", "");

  // Companions: tracked components reachable from a component's module graph
  // (static or dynamic imports). Their classes are NOT folded into the
  // parent's entry above — consumers expand them (see getComponentClasses /
  // createAsExtractor), where each companion can be vetoed individually.
  // Only non-empty lists are emitted.
  lines.push(
    "export const componentCompanions: Readonly<Partial<Record<AsComponentName, readonly AsComponentName[]>>> = {",
  );
  for (const name of Object.keys(componentCompanions).toSorted(cmpEn)) {
    const list = componentCompanions[name];
    if (list.length === 0) continue;
    lines.push(`  ${JSON.stringify(name)}: [`);
    for (const companion of list) lines.push(`    ${JSON.stringify(companion)},`);
    lines.push("  ],");
  }
  lines.push("};", "");

  lines.push("export const helperAliases: Record<string, readonly AsComponentName[]> = {");
  for (const name of Object.keys(helperAliases).toSorted(cmpEn)) {
    lines.push(`  ${JSON.stringify(name)}: [`);
    for (const cls of helperAliases[name]) lines.push(`    ${JSON.stringify(cls)},`);
    lines.push("  ],");
  }
  lines.push("};", "");

  const pkgUnion = PKG_KEYS.map((k) => JSON.stringify(k)).join(" | ");
  lines.push(`export const componentPackages: Record<string, ${pkgUnion}> = {`);
  for (const name of publicNames) {
    lines.push(`  ${JSON.stringify(name)}: ${JSON.stringify(entries[name].pkg)},`);
  }
  lines.push("};", "");

  // Tier 1 (user-tagged primaries) only — used by AsResolver to gate
  // auto-imports. Tier 2 swap-target defaults stay out: users import them
  // explicitly when composing custom defaults; the resolver doesn't
  // auto-magic implementation details.
  lines.push("export const primaryComponents: ReadonlySet<string> = new Set([");
  for (const name of publicNames) {
    if (entries[name].tier === "primary") {
      lines.push(`  ${JSON.stringify(name)},`);
    }
  }
  lines.push("]);", "");

  lines.push(
    "/**",
    " * Own classes + transitively expanded companions for the given components.",
    " * An excluded name contributes nothing and is not traversed through —",
    " * see expandComponentClasses for the exact semantics.",
    " */",
    "export function getComponentClasses(",
    "  names: readonly string[],",
    "  exclude?: ReadonlySet<string>,",
    "): string[] {",
    "  return [...expandComponentClasses(names, componentClasses, componentCompanions, exclude)];",
    "}",
    "",
    "export function getHelperClasses(...helpers: string[]): string[] {",
    "  return getComponentClasses(helpers.flatMap((h) => helperAliases[h] ?? []));",
    "}",
    "",
  );

  const outDir = path.join(PKG_ROOT, "src", "generated");
  fs.mkdirSync(outDir, { recursive: true });
  const outFile = path.join(outDir, "component-classes.ts");
  const content = lines.join("\n").replace(/\r\n/g, "\n");
  fs.writeFileSync(outFile, content, "utf8");

  // Run the workspace formatter so the file shape matches `vp fmt` output
  // exactly — keeps regenerations stable across runs even if the emitter's
  // whitespace drifts from the formatter's preferences.
  execFileSync("vp", ["fmt", path.relative(PKG_ROOT, outFile)], {
    cwd: PKG_ROOT,
    stdio: "inherit",
  });

  console.log(
    `[extract-classes] Wrote ${path.relative(PKG_ROOT, outFile)} — ${
      Object.keys(componentClasses).length
    } components, ${Object.keys(helperAliases).length} helpers.`,
  );

  for (const name of Object.keys(componentClasses).toSorted(cmpEn)) {
    const companions = componentCompanions[name];
    const suffix = companions.length > 0 ? ` + ${companions.length} companions` : "";
    console.log(`  ${name}: ${componentClasses[name].length} classes${suffix}`);
  }
  for (const name of Object.keys(helperAliases).toSorted(cmpEn)) {
    console.log(`  helper ${name}: ${helperAliases[name].length} aliases`);
  }
}

await main();
