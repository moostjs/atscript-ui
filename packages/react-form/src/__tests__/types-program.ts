import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/**
 * The names of the optional props of `T` that take no `undefined` under
 * `exactOptionalPropertyTypes`, where an app cannot hand on a prop it may not have.
 */
export type Refused<T> = T extends unknown
  ? {
      [K in keyof T]-?: object extends Pick<T, K>
        ? { [P in K]: undefined } extends Pick<T, K>
          ? never
          : K
        : never;
    }[keyof T]
  : never;

function exportsOf(url: URL) {
  const file = fileURLToPath(url);
  const { sys } = ts;
  const config = ts.findConfigFile(dirname(file), (path) => sys.fileExists(path))!;
  const { options } = ts.getParsedCommandLineOfConfigFile(
    config,
    { exactOptionalPropertyTypes: true, noEmit: true },
    { ...sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  )!;
  const program = ts.createProgram([file], options);
  const checker = program.getTypeChecker();
  const source = checker.getSymbolAtLocation(program.getSourceFile(file)!)!;
  const symbols = checker
    .getExportsOfModule(source)
    .map((symbol) =>
      symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol,
    );
  return { checker, symbols };
}

/** What each type exported by the file at `url` is under `exactOptionalPropertyTypes`. */
export function exactTypesOf(url: URL): Record<string, string> {
  const { checker, symbols } = exportsOf(url);
  const flags = ts.TypeFormatFlags.InTypeAlias;
  return Object.fromEntries(
    symbols.map((type) => [
      type.name,
      checker.typeToString(checker.getDeclaredTypeOfSymbol(type), undefined, flags),
    ]),
  );
}

/** Words of `@atscript/vue-*` that say nothing to a user of React. */
const VUE = /\bVue\b|v-model|\bprovideAs|\bslots?\b|template ref|\bemit|composable|defineExpose/i;

/**
 * Where the docs of what the module at `url` exports, and of the props of those types, speak of
 * Vue. The core shares its option types with the Vue packages.
 */
export function vueWordsOf(url: URL): string[] {
  const { checker, symbols } = exportsOf(url);
  const found: string[] = [];
  function check(name: string, symbol: ts.Symbol) {
    if (symbol.declarations?.some((node) => /node_modules/.test(node.getSourceFile().fileName))) {
      return;
    }
    const text = ts.displayPartsToString(symbol.getDocumentationComment(checker));
    const word = VUE.exec(text);
    if (word) found.push(`${name}: ${word[0]}`);
  }
  for (const symbol of symbols) {
    check(symbol.name, symbol);
    if (!(symbol.flags & ts.SymbolFlags.Type)) continue;
    const type = checker.getDeclaredTypeOfSymbol(symbol);
    for (const part of type.isUnion() ? type.types : [type]) {
      for (const prop of checker.getPropertiesOfType(part)) {
        check(`${symbol.name}.${prop.name}`, prop);
      }
    }
  }
  return [...new Set(found)];
}
