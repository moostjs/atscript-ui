import type { Extractor } from "unocss";
import { expandComponentClasses } from "./companions";
import {
  type AsComponentName,
  componentClasses,
  componentCompanions,
  componentPackages,
  helperAliases,
} from "./generated/component-classes";
import { kebabize } from "./kebab";

export interface AsExtractorOptions {
  /**
   * Kebab-case component names whose classes should NEVER be added to the
   * safelist, even when the extractor matches them. Use to drop styles for
   * default components the consumer has replaced with their own implementation.
   *
   * Typed against {@link AsComponentName} — a union generated from the
   * published component set — so editors autocomplete the names and typos
   * fail the build instead of silently no-opping.
   *
   * Companions are veto-able too: components a matched component pulls in
   * (statically or lazily — see `componentCompanions`) are expanded
   * per-component, so excluding e.g. `as-config-dialog` / `as-filter-dialog` /
   * `as-preset-dialog` sheds those dialogs' CSS even when you only tag
   * `<AsTableRoot>` — useful when the app never opens them or supplies its
   * own implementations.
   */
  excludeComponents?: AsComponentName[];
}

const OUR_PACKAGE = String.raw`["'\x60]@atscript/(?:vue|react)-(form|table|wf|aooth)["'\x60]`;
const WHOLE_PACKAGE = [
  String.raw`(?:import|export)\s*\*\s*(?:as\s+[\w$]+\s*)?from\s*${OUR_PACKAGE}`,
  // Not in a type, `import("…").AsKpi` or `typeof import("…")`: there is a name, or nothing to show.
  String.raw`(?<!typeof\s|[.\w$])(?:import|require)\s*\((?:\s|/\*[^*]*\*/)*${OUR_PACKAGE}(?!\s*,?\s*\)\s*(?:\[|\.\s*(?!then\b|catch\b|finally\b)))`,
].map((source) => new RegExp(source, "g"));

export function createAsExtractor(opts: AsExtractorOptions = {}): Extractor {
  const exclude = new Set<string>(opts.excludeComponents ?? []);
  const helperNames = Object.keys(helperAliases);
  // Leading `(?:^|[^.\w])` instead of `\b` so member calls like
  // `obj.createDefaultTypes()` don't trigger expansion.
  const helperPattern = helperNames.length
    ? new RegExp(`(?:^|[^.\\w])(${helperNames.join("|")})\\s*\\(`, "g")
    : null;

  return {
    name: "atscript-ui-components",
    order: -1,
    extract({ code }) {
      if (!code) return undefined;

      // Cheap short-circuit: if none of the discriminating substrings are
      // present, no pattern can match. Saves the regex passes on the typical
      // module that has nothing to do with atscript.
      if (
        !code.includes("@atscript/") &&
        !/(?<![\w$])As[A-Z]/.test(code) &&
        !code.includes("<as-") &&
        !helperNames.some((name) => code.includes(name))
      ) {
        return undefined;
      }

      // Collect matched component names first, then expand companions once
      // at the end via the shared walk (tracked components a match pulls in,
      // e.g. lazily-mounted dialogs, each independently veto-able via
      // `excludeComponents`).
      const names = new Set<string>();
      const addClassesFor = (kebab: string) => {
        names.add(kebab);
      };

      for (const [, name] of code.matchAll(
        /['"]@atscript\/(?:vue|react)-(?:form|table|wf|aooth)\/(as-[\w-]+)['"]/g,
      ))
        addClassesFor(name);

      // By name wherever it stands: an import, also of a list of the app that has it from us, a
      // tag, `Tables.AsTable`, `const { AsTable } = await import("…")`. Other names have no classes.
      for (const [name] of code.matchAll(/(?<![\w$])As[A-Z]\w*/g)) addClassesFor(kebabize(name));

      // `import * as Tables`, `export *` and `import("…")` do not say which: all of the package.
      for (const pattern of WHOLE_PACKAGE) {
        for (const [, pkg] of code.matchAll(pattern)) {
          for (const name of Object.keys(componentPackages)) {
            if (componentPackages[name] === pkg) addClassesFor(name);
          }
        }
      }

      for (const [, name] of code.matchAll(/<(as-[\w-]+)/g)) addClassesFor(name);

      if (helperPattern) {
        for (const [, helper] of code.matchAll(helperPattern)) {
          for (const kebab of helperAliases[helper] ?? []) addClassesFor(kebab);
        }
      }

      const matched = expandComponentClasses(
        [...names],
        componentClasses,
        componentCompanions,
        exclude,
      );
      return matched.size > 0 ? matched : undefined;
    },
  };
}
