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

/** `text`: of a file at `url` that is not on the disk. */
function exportsOf(url: URL, more: URL[] = [], text?: string) {
  const file = fileURLToPath(url);
  const { sys } = ts;
  const config = ts.findConfigFile(dirname(file), (path) => sys.fileExists(path))!;
  const { options } = ts.getParsedCommandLineOfConfigFile(
    config,
    { exactOptionalPropertyTypes: true, noEmit: true },
    { ...sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  )!;
  const host = ts.createCompilerHost(options, true);
  if (text !== undefined) {
    const disk = { ...host };
    host.fileExists = (path) => path === file || disk.fileExists(path);
    host.readFile = (path) => (path === file ? text : disk.readFile(path));
    host.getSourceFile = (path, ...rest) =>
      path === file
        ? ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true)
        : disk.getSourceFile(path, ...rest);
  }
  const files = [file, ...more.map((other) => fileURLToPath(other))];
  const program = ts.createProgram(files, options, host);
  const checker = program.getTypeChecker();
  const exportsAt = (at: URL) =>
    checker
      .getExportsOfModule(checker.getSymbolAtLocation(program.getSourceFile(fileURLToPath(at))!)!)
      .map((symbol) =>
        symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol,
      );
  return { checker, exportsAt, symbols: exportsAt(url) };
}

/** What each type exported by the file at `url` is under `exactOptionalPropertyTypes`. */
export function exactTypesOf(url: URL, text?: string): Record<string, string> {
  const { checker, symbols } = exportsOf(url, [], text);
  const flags = ts.TypeFormatFlags.InTypeAlias | ts.TypeFormatFlags.NoTruncation;
  return Object.fromEntries(
    symbols.map((type) => [
      type.name,
      checker.typeToString(checker.getDeclaredTypeOfSymbol(type), undefined, flags),
    ]),
  );
}

/** Words of `@atscript/vue-*` that say nothing to a user of React. */
const VUE =
  /\bVue\b|v-model|\bprovideAs|(?<!\.)\bslots?\b|template ref|\bemit|composable|defineExpose/i;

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

const isForeign = (symbol: ts.Symbol) =>
  !!symbol.declarations?.every((node) => /node_modules/.test(node.getSourceFile().fileName));

/**
 * The types of our packages that what the module at `url` exports is made of (props, options,
 * arguments, results), and that neither it nor the modules `alsoFrom` export: an app cannot name
 * them.
 */
export function unnamedTypesOf(url: URL, alsoFrom: URL[] = []): string[] {
  const { checker, symbols, exportsAt } = exportsOf(url, alsoFrom);
  const known = new Set([...symbols, ...alsoFrom.flatMap(exportsAt)]);
  const seen = new Set<ts.Type>();
  const missing = new Map<string, string>();

  /** Notes a type that a module of ours exports, but not to the app. */
  function name(symbol: ts.Symbol | undefined, at: string) {
    if (!symbol || known.has(symbol) || missing.has(symbol.name) || isForeign(symbol)) return;
    const isExported = symbol.declarations?.some(
      (node) =>
        (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
        ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export,
    );
    if (isExported) missing.set(symbol.name, at);
  }

  function visit(type: ts.Type, at: string): void {
    name(type.aliasSymbol, at);
    if (seen.has(type)) return;
    seen.add(type);
    if (type.isUnionOrIntersection()) {
      for (const part of type.types) visit(part, at);
    }
    if (!(type.flags & ts.TypeFlags.Object)) return;
    for (const arg of checker.getTypeArguments(type as ts.TypeReference)) visit(arg, at);
    name(type.symbol, at);
    if (type.symbol && isForeign(type.symbol)) return;
    for (const signature of type.getCallSignatures()) {
      for (const param of signature.getParameters()) visit(checker.getTypeOfSymbol(param), at);
      visit(signature.getReturnType(), at);
    }
    for (const { type: value } of checker.getIndexInfosOfType(type)) visit(value, at);
    for (const prop of checker.getPropertiesOfType(type)) {
      // A key that is a symbol of ours is no concern of the app.
      if (isForeign(prop) || prop.name.startsWith("__@")) continue;
      visit(checker.getTypeOfSymbol(prop), `${at}.${prop.name}`);
    }
  }

  for (const symbol of symbols) {
    const isType = symbol.flags & ts.SymbolFlags.Type;
    const type = isType ? checker.getDeclaredTypeOfSymbol(symbol) : checker.getTypeOfSymbol(symbol);
    visit(type, symbol.name);
  }
  return [...missing].map(([type, at]) => `${type} (${at})`).toSorted();
}

/**
 * The optional props that take no `undefined` under `exactOptionalPropertyTypes`, of every props
 * and options type the module at `url` exports: `UseAsTagsOptions.max`.
 */
export function refusedPropsOf(url: URL): string[] {
  const { checker, symbols } = exportsOf(url);
  const source = dirname(fileURLToPath(url));
  const lines = symbols
    .filter(
      ({ name, flags, declarations }) =>
        flags & ts.SymbolFlags.Type &&
        /(Props|Options|Controls|Maps|Models)$/.test(name) &&
        // Of the package itself: those of the core are the same for every framework.
        declarations?.every((node) => node.getSourceFile().fileName.startsWith(source)),
    )
    .map((symbol) => {
      const { name } = symbol;
      const type = checker.getDeclaredTypeOfSymbol(symbol) as ts.InterfaceType;
      const params = type.typeParameters ?? type.aliasTypeArguments ?? [];
      const args = params.length > 0 ? `<${params.map(() => "any").join(", ")}>` : "";
      return `export type ${name} = Refused<All.${name}${args}>;`;
    });
  const here = fileURLToPath(import.meta.url).replace(/\.ts$/, "");
  const asked = new URL("./__refused.ts", url);
  const text = [
    `import type * as All from "./${fileURLToPath(url).split("/").at(-1)!.replace(/\.ts$/, "")}";`,
    `import type { Refused } from "${here}";`,
    ...lines,
    // That the check finds one.
    `export type Control = Refused<{ a?: string; b?: string | undefined; c: string }>;`,
  ].join("\n");
  const { Control, ...types } = exactTypesOf(asked, text);
  if (Control !== '"a"') throw new Error(`The check does not work: ${Control}`);
  return Object.entries(types)
    .filter(([, refused]) => refused !== "never")
    .flatMap(([name, refused]) =>
      refused.split(" | ").map((prop) => `${name}.${prop.replaceAll('"', "")}`),
    );
}
