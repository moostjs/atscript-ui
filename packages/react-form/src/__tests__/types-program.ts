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

/** The parsed files: most are the same in every program, those of TypeScript and React above all. */
const sources = new Map<string, ts.SourceFile | undefined>();
const programs = new Map<string, ReturnType<typeof programOf>>();

/** The program of files on the disk, made once for all checks. */
function exportsOf(url: URL, more: URL[] = []) {
  const key = [url, ...more].join(" ");
  let made = programs.get(key);
  if (!made) programs.set(key, (made = programOf(url, more)));
  return made;
}

/** `text`: of a file at `url` that is not on the disk. */
function programOf(url: URL, more: URL[], text?: string) {
  const file = fileURLToPath(url);
  const { sys } = ts;
  const config = ts.findConfigFile(dirname(file), (path) => sys.fileExists(path))!;
  const { options } = ts.getParsedCommandLineOfConfigFile(
    config,
    { exactOptionalPropertyTypes: true, noEmit: true },
    { ...sys, onUnRecoverableConfigFileDiagnostic: () => {} },
  )!;
  const host = ts.createCompilerHost(options, true);
  const disk = { ...host };
  host.getSourceFile = (path, ...rest) => {
    if (text !== undefined && path === file)
      return ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true);
    if (!sources.has(path)) sources.set(path, disk.getSourceFile(path, ...rest));
    return sources.get(path);
  };
  if (text !== undefined) {
    host.fileExists = (path) => path === file || disk.fileExists(path);
    host.readFile = (path) => (path === file ? text : disk.readFile(path));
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
  const { checker, symbols } = programOf(url, [], text);
  const flags = ts.TypeFormatFlags.InTypeAlias | ts.TypeFormatFlags.NoTruncation;
  return Object.fromEntries(
    symbols.map((type) => [
      type.name,
      checker.typeToString(checker.getDeclaredTypeOfSymbol(type), undefined, flags),
    ]),
  );
}

const isForeign = (symbol: ts.Symbol) =>
  !!symbol.declarations?.every((node) => /node_modules/.test(node.getSourceFile().fileName));

/** What {@link visitTypes} tells; `at`: the way there from an export, `useAsForm.submit`. */
interface TypesVisitor {
  /** A type with a name, or its alias; `false`: go no further into it. */
  type?: (symbol: ts.Symbol, at: string) => boolean | void;
  prop?: (symbol: ts.Symbol, at: string) => void;
}

/** Visits what `symbols` are made of: their props, arguments and results, and the types of those. */
function visitTypes(checker: ts.TypeChecker, symbols: ts.Symbol[], visitor: TypesVisitor): void {
  const seen = new Set<ts.Type>();
  function visit(type: ts.Type, at: string): void {
    if (type.aliasSymbol && visitor.type?.(type.aliasSymbol, at) === false) return;
    if (seen.has(type)) return;
    seen.add(type);
    if (type.isUnionOrIntersection()) {
      for (const part of type.types) visit(part, at);
    }
    if (!(type.flags & ts.TypeFlags.Object)) return;
    for (const arg of checker.getTypeArguments(type as ts.TypeReference)) visit(arg, at);
    if (type.symbol && visitor.type?.(type.symbol, at) === false) return;
    if (type.symbol && isForeign(type.symbol)) return;
    for (const signature of type.getCallSignatures()) {
      for (const param of signature.getParameters()) visit(checker.getTypeOfSymbol(param), at);
      visit(signature.getReturnType(), at);
    }
    for (const { type: value } of checker.getIndexInfosOfType(type)) visit(value, at);
    for (const prop of checker.getPropertiesOfType(type)) {
      // A key that is a symbol of ours is no concern of the app.
      if (isForeign(prop) || prop.name.startsWith("__@")) continue;
      const inside = `${at}.${prop.name}`;
      visitor.prop?.(prop, inside);
      visit(checker.getTypeOfSymbol(prop), inside);
    }
  }
  for (const symbol of symbols) {
    const isType = symbol.flags & ts.SymbolFlags.Type;
    const type = isType ? checker.getDeclaredTypeOfSymbol(symbol) : checker.getTypeOfSymbol(symbol);
    visit(type, symbol.name);
  }
}

/** Words of `@atscript/vue-*` that say nothing to a user of React. */
const VUE =
  /\bVue\b|v-model|v-bind|\bprovideAs|inject\(|(?<!\.)\bslots?\b|template ref|\bemit|composable|defineExpose|defineModel|`:\w|<As\w+ :|\bat setup\b|on setup/i;

/**
 * Where the docs of what the module at `url` exports, and of all that is made of, speak of Vue.
 * The core shares its types with the Vue packages.
 */
export function vueWordsOf(url: URL): string[] {
  const { checker, symbols } = exportsOf(url);
  const found = new Set<string>();
  function check(symbol: ts.Symbol, at: string) {
    if (isForeign(symbol)) return;
    const tags = symbol.getJsDocTags(checker).flatMap((tag) => tag.text ?? []);
    const text = ts.displayPartsToString([...symbol.getDocumentationComment(checker), ...tags]);
    const word = VUE.exec(text);
    if (word) found.add(`${at}: ${word[0]}`);
  }
  for (const symbol of symbols) check(symbol, symbol.name);
  visitTypes(checker, symbols, { type: check, prop: check });
  return [...found];
}

/**
 * Where the types of what the module at `url` exports show a type of Vue. `allowed`: the types an
 * app only hands on, and what ties it to the core.
 */
export function vueTypesOf(url: URL, allowed: readonly string[] = []): string[] {
  const { checker, symbols } = exportsOf(url);
  const found = new Set<string>();
  const checked = symbols.filter((symbol) => !allowed.includes(symbol.name));
  visitTypes(checker, checked, {
    type(symbol, at) {
      if (allowed.includes(symbol.name)) return false;
      // Without a name, it shows as the plain object it is.
      if (symbol.name === "__type") return undefined;
      const files = symbol.declarations?.map((node) => node.getSourceFile().fileName) ?? [];
      if (files.some((file) => /node_modules\/@?vue\b/.test(file)))
        found.add(`${at}: ${symbol.name}`);
      return undefined;
    },
  });
  return [...found];
}

/**
 * The types of our packages that what the module at `url` exports is made of (props, options,
 * arguments, results), and that neither it nor the modules `alsoFrom` export: an app cannot name
 * them.
 */
export function unnamedTypesOf(url: URL, alsoFrom: URL[] = []): string[] {
  const { checker, symbols, exportsAt } = exportsOf(url, alsoFrom);
  const known = new Set([...symbols, ...alsoFrom.flatMap(exportsAt)]);
  const missing = new Map<string, string>();
  visitTypes(checker, symbols, {
    /** Notes a type that a module of ours exports, but not to the app. */
    type(symbol, at) {
      if (known.has(symbol) || missing.has(symbol.name) || isForeign(symbol)) return;
      const isExported = symbol.declarations?.some(
        (node) =>
          (ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) &&
          ts.getCombinedModifierFlags(node) & ts.ModifierFlags.Export,
      );
      if (isExported) missing.set(symbol.name, at);
    },
  });
  return [...missing].map(([type, at]) => `${type} (${at})`).toSorted();
}

/**
 * The hooks the module at `url` exports that return an object or a pair whose type neither it nor
 * the modules `alsoFrom` export by a name: an app cannot say what it hands on.
 */
export function unnamedReturnsOf(url: URL, alsoFrom: URL[] = []): string[] {
  const { checker, symbols, exportsAt } = exportsOf(url, alsoFrom);
  const known = new Set([...symbols, ...alsoFrom.flatMap(exportsAt)]);
  const isNamed = (symbol: ts.Symbol | undefined) =>
    !!symbol && (known.has(symbol) || (isForeign(symbol) && symbol.name !== "__type"));
  const isPlain = (type: ts.Type) =>
    !(type.flags & ts.TypeFlags.Object) || type.getCallSignatures().length > 0;
  return symbols
    .filter(({ name }) => /^use[A-Z]/.test(name))
    .filter((hook) =>
      checker
        .getTypeOfSymbol(hook)
        .getCallSignatures()
        .map((signature) => signature.getReturnType())
        .some((type) => {
          if (isPlain(type) || isNamed(type.aliasSymbol)) return false;
          return checker.isTupleType(type) || !isNamed(type.symbol);
        }),
    )
    .map(({ name }) => name);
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
