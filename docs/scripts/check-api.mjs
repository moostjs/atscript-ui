// Compares the API reference with the types of the built packages: `pnpm docs:api`, after a build.
// What it goes by, and how a page shows a part of something: `docs/README.md`.
// `pnpm docs:api --write` writes the list of all exports on `api/index.md`.
import { existsSync, globSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { pathToFileURL } from "node:url";
import { defaultAsVunorOptions } from "@atscript/ui-styles";
import ts from "typescript";
import { indexOf } from "./api-index.mjs";
import { blocksOf, byName, chosen, docs, generated } from "./pages.mjs";

const started = performance.now();
const packagesDir = join(docs, "../packages");
const problems = [];
const report = (page, line, text) => problems.push({ page, line, text });

// ── The pages and their packages ────────────────────────────

const pages = globSync("api/*.md", { cwd: docs })
  .toSorted(byName)
  .map((page) => {
    const lines = readFileSync(join(docs, page), "utf8").split("\n");
    const front = lines[0] === "---" ? lines.slice(1, lines.indexOf("---", 1)).join("\n") : "";
    const title = lines.find((line) => line.startsWith("# ")) ?? "";
    const [, name] =
      /^package:\s*["']?@atscript\/([\w-]+)/m.exec(front) ??
      /@atscript\/([\w-]+)/.exec(title) ??
      [];
    return { page, lines, name, blocks: blocksOf(page) };
  });

const asked = chosen(pages.map(({ page }) => page));

/** The type files of a package, by what an app imports. */
function entriesOf(name) {
  const { exports } = JSON.parse(readFileSync(join(packagesDir, name, "package.json"), "utf8"));
  const entries = Object.entries(exports).map(([path, target]) => {
    const file = target.import?.types ?? target.types;
    return [`@atscript/${name}${path.slice(1)}`, file && join(packagesDir, name, file)];
  });
  const found = entries.filter(([, file]) => file?.endsWith(".d.mts"));
  if (!found.every(([, file]) => existsSync(file))) {
    throw new Error(`@atscript/${name} is not built: run \`pnpm build\` first.`);
  }
  return new Map(found);
}

const documented = [...new Set(pages.map(({ name }) => name).filter(Boolean))];
const entries = new Map(documented.flatMap((name) => [...entriesOf(name)]));

const options = {
  target: ts.ScriptTarget.ESNext,
  lib: ["lib.esnext.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  jsx: ts.JsxEmit.ReactJSX,
  strict: true,
  skipLibCheck: true,
  noEmit: true,
  types: [],
  paths: Object.fromEntries([...entries].map(([path, file]) => [path, [file]])),
};
/** The files made here, which are not on the disk. */
const made = new Map();
const sources = new Map();
const host = ts.createCompilerHost(options);
host.fileExists = (file) => made.has(file) || ts.sys.fileExists(file);
host.readFile = (file) => made.get(file) ?? ts.sys.readFile(file);
// Both programs share the files.
host.getSourceFile = (file, target) => {
  const text = sources.has(file) ? undefined : host.readFile(file);
  if (text !== undefined) sources.set(file, ts.createSourceFile(file, text, target, true));
  return sources.get(file);
};

let program = ts.createProgram([...entries.values()], options, host);
let checker = program.getTypeChecker();

const pascal = (name) => name.replace(/(?:^|-)(\w)/g, (_, letter) => letter.toUpperCase());

/** The exports of a package: name → the entry that has it, the root first, and its symbol. */
function exportsOf(name) {
  const found = new Map();
  for (const [path, file] of entries) {
    if (path !== `@atscript/${name}` && !path.startsWith(`@atscript/${name}/`)) continue;
    const module = checker.getSymbolAtLocation(program.getSourceFile(file));
    for (const item of module ? checker.getExportsOfModule(module) : []) {
      // `…/as-residual-filter` has its component as the default export.
      const component = item.name === "default" ? pascal(path.split("/").at(-1)) : undefined;
      const name = component ?? item.name;
      if (found.has(name)) continue;
      const alias = item.flags & ts.SymbolFlags.Alias;
      const symbol = alias ? checker.getAliasedSymbol(item) : item;
      found.set(name, { path, symbol, named: component ? `default as ${component}` : name });
    }
  }
  return found;
}
const exported = new Map(documented.map((name) => [name, exportsOf(name)]));

/** The names after `/** @internal … *\/ export { … }` in the source: the built types have no comments there. */
function internalExportsOf(name) {
  const file = join(packagesDir, name, "src/index.ts");
  if (!ts.sys.fileExists(file)) return new Set();
  const source = ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
  );
  return new Set(
    source.statements
      .filter(
        (statement) =>
          ts.isExportDeclaration(statement) &&
          statement.exportClause &&
          ts.isNamedExports(statement.exportClause) &&
          ts.getJSDocTags(statement).some(({ tagName }) => tagName.text === "internal"),
      )
      .flatMap(({ exportClause }) => exportClause.elements.map((element) => element.name.text)),
  );
}

const tagged = (symbol, tag) => symbol.getJsDocTags(checker).some(({ name }) => name === tag);
const isOurs = (declaration) => declaration.getSourceFile().fileName.startsWith(packagesDir);

/** Where a type named on a page of the package is imported from: itself, what it depends on, and its types. */
function importsOf(name) {
  const known = new Map([...exported.get(name)].map(([item, { path }]) => [item, path]));
  const add = (item, path) => known.has(item) || known.set(item, path);
  const manifest = JSON.parse(readFileSync(join(packagesDir, name, "package.json"), "utf8"));
  for (const path of Object.keys({ ...manifest.dependencies, ...manifest.peerDependencies })) {
    const other = path.replace("@atscript/", "");
    for (const [item, { path: from }] of exported.get(other) ?? []) add(item, from);
  }
  for (const source of program.getSourceFiles()) {
    if (!source.fileName.startsWith(join(packagesDir, name, "dist"))) continue;
    for (const statement of source.statements) {
      if (!ts.isImportDeclaration(statement)) continue;
      const path = statement.moduleSpecifier.text;
      const names = statement.importClause?.namedBindings;
      if (path.startsWith(".") || !names || !ts.isNamedImports(names)) continue;
      for (const item of names.elements) add((item.propertyName ?? item.name).text, path);
    }
  }
  return known;
}

// ── Names ───────────────────────────────────────────────────

const inCode = (line) => [...line.matchAll(/`([^`]+)`/g)].map(([, code]) => code);
/** `Use…Options`, `as*Shortcuts`: a rule for many names. */
const RULE = /^[A-Za-z]*[…*][A-Za-z]*$/;

/** `row-click` and `rowClick` are one name. */
const plain = (name) => name.replace(/-(\w)/g, (_, letter) => letter.toUpperCase());

const namesOf = (members) => new Set(members.map((member) => plain(member.name)));

/** The names in a text, `form.header` as a whole and in its parts. */
const wordsOf = (text) =>
  new Set([/[\w$.:-]+/g, /[\w$-]+/g].flatMap((word) => text.match(word) ?? []).map(plain));
const rulesOf = (lines) =>
  lines
    .flatMap(inCode)
    .filter((code) => RULE.test(code) && code.length > 6)
    .map((code) => new RegExp(`^${code.replace(/[…*]/, "\\w+")}$`));

/** Exports that no page of the package names. */
function checkNames(name) {
  const own = pages.filter((page) => page.name === name);
  const lines = own.flatMap((page) => page.lines);
  const words = new Set(lines.flatMap((line) => line.match(/[A-Za-z_$][\w$]*/g) ?? []));
  const rules = rulesOf(lines);
  const internal = internalExportsOf(name);
  const missing = [...exported.get(name)]
    .filter(([item, { symbol }]) => {
      return (
        !words.has(item) &&
        !rules.some((rule) => rule.test(item)) &&
        !internal.has(item) &&
        !tagged(symbol, "internal")
      );
    })
    .map(([item]) => item);
  if (missing.length) {
    const text = `no page names ${missing.length} exports of @atscript/${name}: `;
    report(own[0].page, 1, text + missing.toSorted(byName).join(", "));
  }
}

/** `import { … } from "@atscript/…"` in any example of a page. */
function checkImports({ page, blocks }) {
  for (const { code, line } of blocks) {
    for (const match of code.matchAll(
      /import\s+(?:type\s+)?\{([^}]*)\}\s*from\s*["'](@atscript\/[^"']+)["']/g,
    )) {
      const [, listed, path] = match;
      const at = line + code.slice(0, match.index).split("\n").length;
      if (!entries.has(path)) {
        // A `.as` file and the like is no `.d.mts`; of other packages nothing is known.
        const [, name, ...rest] = path.split("/");
        const isKnown = !documented.includes(name) || rest.join("/").includes(".");
        if (!isKnown) report(page, at, `there is no \`${path}\``);
        continue;
      }
      const module = checker.getSymbolAtLocation(program.getSourceFile(entries.get(path)));
      const names = new Set(checker.getExportsOfModule(module).map((item) => item.name));
      for (const item of listed.replace(/\/\/.*$/gm, "").split(",")) {
        const [wanted] = item
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/);
        if (wanted && !names.has(wanted))
          report(page, at, `\`${path}\` has no export \`${wanted}\``);
      }
    }
  }
}

// ── Signatures ──────────────────────────────────────────────

const imports = new Map(documented.map((name) => [name, importsOf(name)]));
/** What is compared once all blocks are written: two types each. */
const pairs = [];
const KINDS = {
  [ts.SyntaxKind.InterfaceDeclaration]: "interface",
  [ts.SyntaxKind.TypeAliasDeclaration]: "type",
  [ts.SyntaxKind.ClassDeclaration]: "class",
  [ts.SyntaxKind.FunctionDeclaration]: "function",
};

const HELPERS = `
type Props<C> = C extends new (...a: any) => { $props: infer P } ? NonNullable<P>
  : C extends (props: infer P, ...a: any) => any ? P : never;
type Slots<C> = C extends new (...a: any) => { $slots: infer S } ? S
  : C extends (props: any, ctx: { slots: infer S }, ...a: any) => any ? S : never;`;

const SOMETHING = /(?<=[:=|&,<(]\s*)\{\s*…\s*\}/g;
/** An ellipsis in the code itself, `{ a: string; … }`: made a comment. */
const ELLIPSIS = /(?<=^(?:(?!\/\/|\/\*|^\s*\*).)*[{;,\s])…(?=[\s};,]|$)/gm;
const isExample = (node) =>
  ts.isExpressionStatement(node) ||
  !!node.body ||
  (ts.isVariableStatement(node) &&
    node.declarationList.declarations.some(
      (item) => item.initializer && !ts.isLiteralExpression(item.initializer),
    )) ||
  (ts.isClassDeclaration(node) && node.members.some((member) => member.body));

/** The declarations of a block, each under a name of its own next to the real one. */
function writeBlock({ page, name }, block) {
  const shown = block.code
    // Our own names come from `imports`; the lines stay.
    .replace(/^import [^;]*? from ["']@atscript\/[^;]*;/gm, (text) => text.replace(/[^\n]/g, " "))
    .replace(SOMETHING, "any")
    .replace(ELLIPSIS, "/*…*/");
  const parsed = ts.createSourceFile("block.d.ts", shown, options.target, true);
  // Code that runs is an example, no signature.
  if (parsed.statements.some(isExample)) return;
  const declared = [];
  for (const node of parsed.statements) {
    const kind = KINDS[node.kind];
    if (kind && node.name) declared.push({ node, name: node.name, kind });
    if (!ts.isVariableStatement(node)) continue;
    for (const item of node.declarationList.declarations) {
      if (item.type && ts.isIdentifier(item.name)) {
        declared.push({ node: item, name: item.name, kind: "const" });
      }
    }
  }
  if (!declared.length) return;
  const own = exported.get(name);
  const known = imports.get(name);
  // A type of the package that is shown again under the name of its component: `AsFormProps`.
  const componentOf = (item) => {
    const component = item.endsWith("Props") && item.slice(0, -"Props".length);
    return component && !own.has(item) && own.has(component) ? component : undefined;
  };
  const real = (item) => known.has(item) && !componentOf(item);
  let code = shown;
  for (const { name: at } of declared.toReversed()) {
    if (real(at.text)) code = `${code.slice(0, at.end)}__doc${code.slice(at.end)}`;
  }
  const words = new Set([...shown.matchAll(/(?<![.\w$])[A-Za-z_$][\w$]*/g)].map(([word]) => word));
  const foreign = parsed.statements.filter(ts.isImportDeclaration).map((node) => node.getText());
  const needed = [...words].filter((item) => real(item) && !wordsOf(foreign.join(" ")).has(item));
  const compared = [];
  for (const { node, name: at, kind } of declared) {
    const item = at.text;
    const line = block.line + 1 + parsed.getLineAndCharacterOfPosition(at.getStart()).line;
    const component = componentOf(item);
    if (!own.has(item) && !known.has(item)) {
      report(page, line, `\`${item}\` is not exported by @atscript/${name}`);
    }
    if (!real(item) && !component) continue;
    // One entry for the overloads of a function.
    if (compared.some((other) => other.item === item)) continue;
    const params = [...(node.typeParameters ?? [])];
    const names = params.map((param) => param.name.text);
    const list = params.map(({ name: { text }, constraint }) =>
      constraint ? `${text} extends ${constraint.getText()}` : text,
    );
    compared.push({ item, kind, line, names, list, component });
  }
  const types = compared.map(({ item, kind, names, list, component }, index) => {
    const head = `\ntype $${index}${list.length ? `<${list.join(", ")}>` : ""} = `;
    const args = names.length ? `<${names.join(", ")}>` : "";
    if (component) return `${head}[${item}${args}, Props<typeof ${component}>];`;
    const symbol = own.get(item)?.symbol ?? symbolOf(known.get(item), item);
    const value = kind === "function" || kind === "const" ? "typeof " : "";
    const realArgs = argsFor(symbol, names, kind === "function");
    return `${head}[${value}${item}__doc${args}, ${value}${item}${realArgs}];`;
  });
  for (const { component } of compared) if (component) needed.push(component);
  const head = [...new Set(needed)].map(
    (item) => `import type { ${own.get(item)?.named ?? item} } from "${known.get(item)}"; `,
  );
  // The code starts on the second line, as in the page: the first one is that of the fence.
  const text = `${head.join("")}\n${code}\n${types.join("")}${HELPERS}\nexport {};\n`;
  const file = join(packagesDir, name, `__docs__/${page.replace(/\W/g, "-")}-${block.line}.d.ts`);
  made.set(file, text);
  pairs.push({ page, block, file, name, compared });
}

function symbolOf(path, item) {
  const name = path.split("/")[1];
  return exported.get(name)?.get(item)?.symbol;
}

/** The type arguments for the real one: those of the page, and `any` for what the page leaves out. */
function argsFor(symbol, names, called) {
  const declarations = symbol?.declarations ?? [];
  const lists = called
    ? signaturesOf(symbol).map((signature) => signature.getDeclaration()?.typeParameters ?? [])
    : [declarations.find((node) => node.typeParameters)?.typeParameters ?? []];
  const [list = []] = lists;
  if (!list.length || lists.some((other) => other.length !== list.length)) {
    return symbol || !names.length ? "" : `<${names.join(", ")}>`;
  }
  return `<${[...list].map((_, index) => names[index] ?? "any").join(", ")}>`;
}

function signaturesOf(symbol) {
  const [node] = symbol?.declarations ?? [];
  return node ? checker.getTypeOfSymbolAtLocation(symbol, node).getCallSignatures() : [];
}

for (const page of pages) {
  if (page.name && !exported.has(page.name))
    throw new Error(`${page.page}: no package ${page.name}`);
  const signatures = page.blocks.filter(
    ({ lang, words }) => lang === "typescript" && !words.includes("fragment"),
  );
  if (page.name) for (const block of signatures) writeBlock(page, block);
  else if (signatures.length)
    report(page.page, signatures[0].line, "`package:` is missing in the frontmatter");
}

// ── The comparison ──────────────────────────────────────────

/** The components of a package, with what a page can say about them. */
const components = new Map();
for (const name of documented) {
  const names = [...exported.get(name).keys()].filter((item) => /^As[A-Z]/.test(item));
  const values = names.filter((item) => {
    const { symbol } = exported.get(name).get(item);
    return symbol.flags & ts.SymbolFlags.Value && !(symbol.flags & ts.SymbolFlags.Class);
  });
  if (!values.length) continue;
  const file = join(packagesDir, name, "__docs__/components.d.ts");
  const lines = values.map(
    (item) =>
      `import type { ${exported.get(name).get(item).named} } from "${exported.get(name).get(item).path}";\n` +
      `type $${item} = [Props<typeof ${item}>, Slots<typeof ${item}>];`,
  );
  made.set(file, `${lines.join("\n")}${HELPERS}\nexport {};\n`);
  components.set(name, { file, names: values });
}

program = ts.createProgram([...entries.values(), ...made.keys()], options, host, program);
checker = program.getTypeChecker();
for (const name of documented) exported.set(name, exportsOf(name));

const flat = (text) =>
  text
    .replace(/\/\*[^]*?\*\/|\/\/.*$/gm, "")
    .replace(/\s+/g, " ")
    .trim();
const short = (text) => (text.length > 220 ? `${text.slice(0, 220)}…` : text);
const print = (type) =>
  short(checker.typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation));
/** A member or a parameter as its declaration says it. */
const say = (symbol) => {
  const [node] = symbol.declarations ?? [];
  return short(node ? flat(node.getText()).replace(/[;,]$/, "") : symbol.name);
};
const has = (type, flags) => (type.flags & flags) !== 0;
const isLoose = (type) => has(type, ts.TypeFlags.Any);
const isOptional = (symbol) =>
  (symbol.flags & ts.SymbolFlags.Optional) !== 0 ||
  (symbol.valueDeclaration &&
    ts.isParameter(symbol.valueDeclaration) &&
    (!!symbol.valueDeclaration.questionToken || !!symbol.valueDeclaration.initializer));
const typeOf = (symbol) => checker.getTypeOfSymbol(symbol);
const isUndefined = (type) => has(type, ts.TypeFlags.Undefined);
const defined = (type) =>
  type.isUnion() ? checker.getUnionType(type.types.filter((part) => !isUndefined(part))) : type;
/** The types of two members: that one can be left out is told on its own. */
const typesOfBoth = (a, b) =>
  [a, b].map((item) => (isOptional(a) || isOptional(b) ? defined(typeOf(item)) : typeOf(item)));
/** The values of a type like `"asc" | "desc"`. */
const literalsOf = (type) =>
  (type.isUnion() ? type.types : [type])
    .filter((part) => part.isStringLiteral())
    .map(({ value }) => JSON.stringify(value));
const fits = (from, to) => checker.isTypeAssignableTo(from, to);
/** The same but for `readonly`. */
function same(a, b) {
  if (fits(a, b) && fits(b, a)) return true;
  const [textA, textB] = [a, b].map((type) =>
    checker
      .typeToString(type, undefined, ts.TypeFormatFlags.NoTruncation)
      .replaceAll("readonly ", ""),
  );
  return textA === textB;
}

const PARTIAL = /(?:\/\/|\/\*)\s*(?:…|\.\.\.)/;
/** Whether a shape says with a comment that it is only a part: between its own members, not inside of them. */
function isPartial(node) {
  if (!node.members) return !!ts.forEachChild(node, isPartial);
  const { text } = node.getSourceFile();
  let from = node.members.pos;
  const between = node.members.map((member) => {
    const part = text.slice(from, member.getStart());
    from = member.end;
    return part;
  });
  return PARTIAL.test([...between, text.slice(from, node.end)].join("\n"));
}

const isPublic = (symbol) =>
  !/^__|#/.test(symbol.name) &&
  !(symbol.declarations ?? []).some(
    (node) =>
      ts.getCombinedModifierFlags(node) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected),
  );

/**
 * Compares what a page declares with the real type. `at` says where: a line, a name for it, and how
 * both are written.
 */
function compare(doc, real, at, tell) {
  if (doc === real || isLoose(doc) || isLoose(real)) return;
  if (at.said && at.is === at.said) return;
  if (at.dropped?.test(at.is)) return;
  const node = at.node ?? doc.symbol?.declarations?.[0];
  const isShown = !!at.node || node?.getSourceFile() === at.source;
  const [docCall, ...docMore] = doc.getCallSignatures();
  const [realCall, ...realMore] = real.getCallSignatures();
  if (isShown && docCall && realCall && !docMore.length && !realMore.length) {
    compareCall(docCall, realCall, at, tell, false);
    return;
  }
  const isList = checker.isArrayType(doc) || checker.isTupleType(doc);
  if (isShown && listsMembers(node) && isShape(doc) && isShape(real) && !docCall && !isList) {
    compareMembers(doc, real, node, at, tell);
    return;
  }
  if (at.node && !listsMembers(at.node) && PARTIAL.test(at.node.getText())) return;
  const options = literalsOf(doc);
  const others =
    options.length && (at.isInput || at.node)
      ? literalsOf(real).filter((item) => !options.includes(item))
      : [];
  if (others.length) {
    tell(at.line, `${at.what} can also be ${others.map((item) => `\`${item}\``).join(", ")}`);
    return;
  }
  const isSame = same(doc, real);
  // The shapes in it one by one: an option too many does not make types incompatible.
  let isCompared = false;
  const partsOf = (type) => (type.isUnion() ? type.types : checker.getTypeArguments(type)) ?? [];
  const realParts = partsOf(real);
  for (const [index, part] of partsOf(doc).entries()) {
    const own = part.symbol?.declarations?.[0];
    if (own?.getSourceFile() !== at.source || !ts.isTypeLiteralNode(own)) continue;
    const match = doc.isUnion()
      ? realParts.find((other) => isShape(other) && same(part, other))
      : doc.symbol === real.symbol && realParts[index];
    if (!match) continue;
    compare(part, match, { ...at, node: undefined, is: undefined, said: undefined }, tell);
    isCompared = true;
  }
  // A constant may be shown with a wider type, and what a reader gives with a narrower one.
  if (isCompared || isSame || (at.isConst && fits(real, doc)) || (at.isInput && fits(doc, real)))
    return;
  const its = !at.is || /\["|\btypeof /.test(at.is) ? print(real) : short(at.is);
  tell(at.line, `${at.what} is \`${its}\`, not \`${short(at.said ?? print(doc))}\``);
}

const isShape = (type) => has(type, ts.TypeFlags.Object | ts.TypeFlags.Intersection);
const listsMembers = (node) =>
  !!node.members ||
  (ts.isIntersectionTypeNode(node) && node.types.some(listsMembers)) ||
  (ts.isParenthesizedTypeNode(node) && listsMembers(node.type));

/** How a type is written, without comments. */
const written = (type) => type && flat(type.getText()).replace(/^\| /, "");

function compareMembers(doc, real, node, at, tell) {
  const members = checker.getPropertiesOfType(doc);
  for (const member of members) {
    const [own] = member.declarations ?? [];
    if (own?.getSourceFile() !== at.source) continue;
    const other = findMember(real, member.name);
    const line = at.lineOf(own);
    if (!other) {
      tell(line, `${at.what} has no \`${member.name}\``);
      continue;
    }
    const what = `\`${member.name}\` of ${at.what}`;
    compareOptional(member, other, { line, what }, tell);
    compareDefault(member, other, { line, what }, tell);
    if (!own.type && ts.isPropertySignature(own)) continue;
    // A component of any data: the type is that of the app.
    if (at.component && has(typeOf(other), ts.TypeFlags.Unknown)) continue;
    const is = written(other.declarations?.[0]?.type);
    const said = written(own.type);
    const next = { ...at, line, what, is, said, isConst: false, node: undefined };
    compare(...typesOfBoth(member, other), next, tell);
  }
  // Those of a component may stand in the text below: `checkPage`.
  if (at.component || isPartial(node)) return;
  const names = new Set(members.map((member) => plain(member.name)));
  const missing = membersOf(real).filter((member) => !names.has(plain(member.name)));
  if (!missing.length) return;
  const some = missing.slice(0, 6).map((member) => `\`${say(member)}\``);
  const more = missing.length - some.length;
  tell(
    at.line,
    `${at.what} lacks ${some.join(", ")}` +
      (more ? ` and ${more} more. A part of it says so with \`// …\`` : ""),
  );
}

function compareOptional(doc, real, { line, what }, tell) {
  if (!!isOptional(doc) === !!isOptional(real)) return;
  tell(line, `${what} is ${isOptional(real) ? "optional" : "required"}`);
}

function findMember(type, name) {
  const found = checker.getPropertyOfType(type, name);
  if (found) return found;
  return checker.getPropertiesOfType(type).find((member) => plain(member.name) === plain(name));
}

/** The members of our own: without those of an element of the page, or of a component as such. */
function membersOf(type) {
  return checker
    .getPropertiesOfType(type)
    .filter(
      (member) =>
        isPublic(member) && (member.declarations ?? []).some(isOurs) && !tagged(member, "internal"),
    );
}

/** `isOwn`: a function with its name, not the type of a callback. */
function compareCall(doc, real, at, tell, isOwn) {
  const mine = doc.getParameters();
  const theirs = real.getParameters();
  // Types with a parameter of the signature itself cannot be compared one by one.
  const generics = [doc, real].flatMap(
    (call) => call.typeParameters?.map((type) => type.symbol.name) ?? [],
  );
  const isGeneric = (type) => generics.some((name) => new RegExp(`\\b${name}\\b`).test(type));
  const next = { ...at, node: undefined, isConst: false };
  for (const [index, other] of theirs.entries()) {
    const param = mine[index];
    if (!param) {
      if (isOwn || !isOptional(other)) tell(at.line, `${at.what} also takes \`${say(other)}\``);
      continue;
    }
    if (isRenamed(param, other, theirs)) {
      tell(
        at.line,
        `parameter ${index + 1} of ${at.what} is \`${other.name}\`, not \`${param.name}\``,
      );
      continue;
    }
    const what = `\`${param.name}\` of ${at.what}`;
    // Of a callback the reader writes, it is enough to know which parameters may be missing.
    if (!at.isInput || isOptional(other))
      compareOptional(param, other, { line: at.line, what }, tell);
    const said = written(param.valueDeclaration?.type);
    const is = written(other.valueDeclaration?.type);
    if (!said || isGeneric(said) || isGeneric(is)) continue;
    compare(...typesOfBoth(param, other), { ...next, what, is, said, isInput: !at.isInput }, tell);
  }
  if (mine.length > theirs.length && !theirs.at(-1)?.valueDeclaration?.dotDotDotToken) {
    const more = mine.slice(theirs.length).map((param) => `\`${param.name}\``);
    tell(at.line, `${at.what} takes no ${more.join(", ")}`);
  }
  const said = written(doc.getDeclaration()?.type);
  const is = written(real.getDeclaration()?.type);
  const inferred = real.getDeclaration()?.typeParameters?.filter((param) => !param.default) ?? [];
  const isTyped = inferred.some(({ name }) => new RegExp(`\\b${name.text}\\b`).test(is));
  if (isOwn && said && isTyped && !doc.getDeclaration().typeParameters) {
    tell(at.line, `the result of ${at.what} is \`${short(is)}\`, not \`${said}\``);
    return;
  }
  if (!said || isGeneric(said) || isGeneric(is)) return;
  const results = [doc, real].map((call) => checker.getReturnTypeOfSignature(call));
  compare(...results, { ...next, what: `the result of ${at.what}`, is, said }, tell);
}

/** A name matters where another parameter could stand in its place: `(from, to)` for `(skip, limit)`. */
function isRenamed(doc, real, all) {
  const [a, b] = [doc.name.toLowerCase(), real.name.toLowerCase()];
  if (a.includes(b) || b.includes(a) || a.startsWith("__") || b.startsWith("__")) return false;
  return all.some(
    (other) => other !== real && (other.name === doc.name || same(typeOf(other), typeOf(real))),
  );
}

/** A default that both state, in the words "Default `x`". */
const DEFAULT =
  /\bdefaults?(?: to)?:? (`?)("[^"]*"|'[^']*'|-?\d+(?:\.\d+)?|true|false)\1(?=[\s.;,:]|$)/i;
const defaultIn = (text) => DEFAULT.exec(text)?.[2].replaceAll(/["']/g, "");
const commentOf = (symbol) => {
  const [node] = symbol.declarations ?? [];
  if (!node) return "";
  const [end] = node.getSourceFile().text.slice(node.end).split("\n");
  // The first line before a member is the end of the one above.
  const above = node
    .getFullText()
    .slice(0, node.getStart() - node.pos)
    .replace(/^.*\n/, "");
  return above + (/^[;,]?\s*\/\//.test(end) ? end : "");
};

function compareDefault(doc, real, { line, what }, tell) {
  const said = defaultIn(commentOf(doc));
  const its = defaultIn(commentOf(real));
  if (said !== undefined && its !== undefined && said !== its) {
    tell(line, `the default of ${what} is \`${its}\`, not \`${said}\``);
  }
}

/** The props, events and slots of a component, and the defaults Vue goes by. */
for (const [name, { file, names }] of components) {
  const source = program.getSourceFile(file);
  // Its module is there to be run in Node too: a server renders with it.
  const main = join(packagesDir, name, "dist/index.mjs");
  const values = name.startsWith("vue-") ? await import(pathToFileURL(main).href) : {};
  const found = new Map();
  for (const node of source.statements) {
    if (!ts.isTypeAliasDeclaration(node) || !node.name.text.startsWith("$")) continue;
    const component = node.name.text.slice(1);
    const [props, slots] = node.type.elements.map((item) => checker.getTypeAtLocation(item));
    if (!names.includes(component) || has(props, ts.TypeFlags.Never)) continue;
    const { emits = [], props: own = {} } = values[component] ?? {};
    const emitted = Array.isArray(emits) ? emits : Object.keys(emits);
    const events = new Map(emitted.map((event) => [plain(`on-${event}`), event]));
    const defaults = Object.entries(own ?? {}).filter(([, prop]) =>
      ["string", "number", "boolean"].includes(typeof prop?.default),
    );
    found.set(component, {
      type: props,
      events,
      props: membersOf(props).filter((member) => !events.has(plain(member.name))),
      slots: has(slots, ts.TypeFlags.Never) ? [] : membersOf(slots),
      defaults: new Map(defaults.map(([prop, { default: value }]) => [prop, String(value)])),
    });
  }
  components.set(name, found);
}

for (const { page, block, file, name, compared } of pairs) {
  const source = program.getSourceFile(file);
  const lineOf = (node) =>
    block.line + source.getLineAndCharacterOfPosition(node.getStart(source)).line;
  const [broken] = program.getSyntacticDiagnostics(source);
  if (broken) {
    const line = block.line + source.getLineAndCharacterOfPosition(broken.start).line;
    report(
      page,
      line,
      `not TypeScript: ${ts.flattenDiagnosticMessageText(broken.messageText, " ")}`,
    );
  }
  for (const { code, start, length } of broken ? [] : program.getSemanticDiagnostics(source)) {
    // "Cannot find name". What stands after the block is ours.
    const line = source.getLineAndCharacterOfPosition(start).line;
    if (![2304, 2552, 2503].includes(code) || line > block.lines.length) continue;
    const item = source.text.slice(start, start + length);
    report(page, block.line + line, `\`${item}\` is not exported: a reader cannot import it`);
  }
  for (const [index, { item, kind, line, names, component }] of compared.entries()) {
    const alias = source.statements.find(
      (node) => ts.isTypeAliasDeclaration(node) && node.name.text === `$${index}`,
    );
    const [doc, real] = alias.type.elements.map((node) => checker.getTypeAtLocation(node));
    const known = component && components.get(name)?.get(component);
    const what = component ? `\`<${component}>\`` : `\`${item}\``;
    const { type } = source.statements.find((node) => node.name?.text === `${item}__doc`) ?? {};
    const its = exported.get(name).get(item)?.symbol.declarations?.[0];
    const at = { source, line, lineOf, what, component: known, isConst: kind === "const" };
    at.isInput = /(?:Options|Props)$/.test(item);
    // Without the type parameters of an interface its members have the types they stand for.
    const left = (its?.typeParameters ?? []).slice(names.length).map((param) => param.name.text);
    if (left.length && kind !== "function") at.dropped = new RegExp(`\\b(?:${left.join("|")})\\b`);
    if (kind === "type")
      Object.assign(at, { node: type, said: written(type), is: written(its?.type) });
    const seen = new Set();
    const tell = (to, text) => {
      if (!seen.has(text)) report(page, to, text);
      seen.add(text);
    };
    if (isLoose(doc) || isLoose(real)) continue;
    if (kind === "function")
      compareOverloads(doc.getCallSignatures(), real.getCallSignatures(), at, tell);
    else compare(doc, real, at, tell);
  }
}

/** Each signature of the page against the one of the real function it fits best. */
function compareOverloads(docs, reals, at, tell) {
  for (const doc of docs) {
    const line = doc.getDeclaration() ? at.lineOf(doc.getDeclaration()) : at.line;
    const tries = reals.map((real) => {
      const found = [];
      compareCall(doc, real, { ...at, line }, (to, text) => found.push([to, text]), true);
      return found;
    });
    const [best = []] = tries.toSorted((a, b) => a.length - b.length);
    for (const [to, text] of best) tell(to, text);
  }
}

// ── Tables ──────────────────────────────────────────────────

const HEADS = [
  [/^props?$/i, "props"],
  [/^(?:events?|emits?)$/i, "events"],
  [/^slots?$/i, "slots"],
  [/^options?$/i, "options"],
  [/^(?:functions?|methods?|members?|fields?|part of the state|state)$/i, "members"],
  [/^(?:exports?|hooks?|composables?|components?|types?)$/i, "exports"],
];
const cellsOf = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim());

/** Members that several components have from one type: that type is described once. */
const uses = new Map();
for (const found of components.values()) {
  for (const { props } of found.values()) {
    for (const { declarations } of props) {
      uses.set(declarations[0], (uses.get(declarations[0]) ?? 0) + 1);
    }
  }
}
const isShared = ({ declarations }) => uses.get(declarations[0]) > 2;

const bare = (event) => event[2].toLowerCase() + event.slice(3);

function checkPage({ page, name, lines, blocks }) {
  const own = exported.get(name);
  const known = imports.get(name);
  const ours = components.get(name);
  const code = new Set();
  for (const { line, lines: inside } of blocks) {
    for (let index = line - 1; index <= line + inside.length; index++) code.add(index);
  }
  const headings = lines.flatMap((text, index) => {
    const [, marks, title] = (!code.has(index) && /^(#{2,6}) (.*?)(?: \{#.*\})?$/.exec(text)) || [];
    if (!marks) return [];
    const named = inCode(title).flatMap((item) => /^<?([A-Za-z_$][\w$]*)/.exec(item)?.[1] ?? []);
    return [{ index, depth: marks.length, named, words: title.match(/[A-Za-z_$][\w$]*/g) ?? [] }];
  });
  /** The heading a line stands below, up to the one that names an export. */
  const ownerAt = (index) => {
    let depth = Infinity;
    for (const heading of headings.toReversed()) {
      if (heading.index > index || heading.depth >= depth) continue;
      ({ depth } = heading);
      const owner = [...heading.named, ...heading.words.filter((word) => ours?.has(word))].find(
        (item) => own.has(item),
      );
      if (owner) return { heading, owner };
    }
    return {};
  };

  for (const { index, depth, named } of headings) {
    // Below the heading of a type stand its members.
    const above = headings.findLast((other) => other.index < index && other.depth < depth);
    if (above?.named.some((item) => own.has(item))) continue;
    for (const item of named) {
      const isName = /^[A-Z]\w*[a-z]\w*$|^(?:use|create|provide)[A-Z]/.test(item);
      if (isName && !known.has(item)) {
        report(page, index + 1, `\`${item}\` is not exported by @atscript/${name}`);
      }
    }
  }

  /** What each section lists: all of it has to be there. */
  const listed = new Map();
  const list = ({ heading, owner }, kind) => {
    if (!heading) return;
    if (!listed.has(heading)) listed.set(heading, { owner, kinds: new Set() });
    listed.get(heading).kinds.add(kind);
  };
  for (const heading of headings) {
    const component = heading.words.find((word) => ours?.has(word));
    if (component) list({ heading, owner: component }, "props");
  }
  lines.forEach((text, index) => {
    if (code.has(index) || !/^\s*\|[\s:|-]+\|\s*$/.test(text)) return;
    const [head] = cellsOf(lines[index - 1]);
    const [, kind] = HEADS.find(([pattern]) => pattern.test(head.replaceAll("`", ""))) ?? [];
    const at = ownerAt(index);
    const pool = kind && poolOf(kind, at.owner);
    if (!pool) return;
    if (kind !== "exports") list(at, kind);
    for (let row = index + 1; /^\s*\|/.test(lines[row] ?? ""); row++)
      checkRow(lines[row], row + 1, pool);
  });

  function checkRow(text, line, { names, what, defaults }) {
    const [first, ...others] = cellsOf(text);
    let isNested = false;
    for (const item of inCode(first)) {
      const [, word] = /^<?([A-Za-z_$][\w$.:-]*)/.exec(item) ?? [];
      if (!word || RULE.test(item)) continue;
      // `preset.apply(id)`, `rename`: what follows may be of `preset` too.
      const [start] = word.split(/[.:]/);
      if (!isNested && ![word, start].some((part) => names.has(plain(part)))) {
        report(page, line, `${what} no \`${word}\``);
      }
      isNested ||= start !== word;
      const its = defaults?.get(plain(word));
      const said = defaultIn(others.join(" "));
      if (its !== undefined && said !== undefined && its !== said) {
        report(page, line, `the default of \`${word}\` is \`${its}\`, not \`${said}\``);
      }
    }
  }

  function poolOf(kind, owner) {
    if (kind === "exports") {
      return { names: new Set([...known.keys()].map(plain)), what: `@atscript/${name} has` };
    }
    if (!owner) return undefined;
    const what = `\`${owner}\` has`;
    const component = ours?.get(owner);
    if (component) {
      const props = namesOf(checker.getPropertiesOfType(component.type));
      const events = [...component.events.keys(), ...props].filter((item) => /^on[A-Z]/.test(item));
      if (kind === "events") return { names: new Set([...events, ...events.map(bare)]), what };
      if (kind === "slots" && component.slots.length)
        return { names: namesOf(component.slots), what };
      if (kind !== "props" && kind !== "options") return undefined;
      return { names: props, what, defaults: component.defaults };
    }
    if (kind === "events" || kind === "slots") return undefined;
    const members = typesOf(own.get(owner).symbol, kind).flatMap(allMembers);
    if (!members.length) return undefined;
    // A table of functions can have some of the package among them.
    return {
      names: new Set([...namesOf(members), ...(kind === "members" ? known.keys() : [])]),
      what,
    };
  }

  for (const [heading, { owner, kinds }] of listed) {
    const end = headings.find(
      ({ index, depth }) => index > heading.index && depth <= heading.depth,
    );
    const section = lines.slice(heading.index, end?.index);
    if (section.some((line) => PARTIAL.test(line))) continue;
    const words = wordsOf(section.join("\n"));
    const rules = rulesOf(section);
    const lacks = (what, names) => {
      const missing = names.filter(
        (item) => !words.has(item) && !rules.some((rule) => rule.test(item)),
      );
      if (!missing.length) return;
      const all = [...new Set(missing)].join(", ");
      report(page, heading.index + 1, `\`${owner}\`: the section does not name the ${what} ${all}`);
    };
    // What a type has that the section names (`UseTableOptions`) is described with that type.
    const types = [...words].filter((word) => own.has(word) && /(?:Props|Options)$/.test(word));
    for (const type of types) {
      const members = typesOf(own.get(type).symbol, "members").flatMap(allMembers);
      for (const member of members) words.add(plain(member.name));
    }
    const unnamed = (members) =>
      members.map((member) => member.name).filter((item) => !words.has(plain(item)));
    const component = ours?.get(owner);
    if (component) {
      lacks("props", unnamed(component.props.filter((member) => !isShared(member))));
      // `update:…` comes with the prop.
      const events = [...component.events].filter(
        ([prop, event]) =>
          !event.startsWith("update:") && !words.has(prop) && !words.has(plain(event)),
      );
      lacks(
        "events",
        events.map(([, event]) => event),
      );
      lacks("slots", unnamed(component.slots));
      continue;
    }
    const kind = kinds.has("members") ? "members" : "options";
    lacks(kind, unnamed(typesOf(own.get(owner).symbol, kind).flatMap(membersOf)));
  }
}

/** What a table below a name lists: the options of a function, or the members of a type or of a result. */
function typesOf(symbol, kind) {
  const signatures = signaturesOf(symbol);
  if (!signatures.length) {
    return symbol.flags & ts.SymbolFlags.Type ? [checker.getDeclaredTypeOfSymbol(symbol)] : [];
  }
  const types = signatures.flatMap((signature) =>
    kind === "members"
      ? [checker.getReturnTypeOfSignature(signature)]
      : signature.getParameters().map((param) => checker.getNonNullableType(typeOf(param))),
  );
  return types.filter((type) =>
    allMembers(type).some((member) => member.declarations?.some(isOurs)),
  );
}

/** Of a union too: options that exclude each other are all options. */
function allMembers(type) {
  return type.isUnion() ? type.types.flatMap(allMembers) : checker.getPropertiesOfType(type);
}

// ── The report ──────────────────────────────────────────────

for (const name of documented) checkNames(name);
for (const page of pages) {
  if (page.name) checkPage(page);
  checkImports(page);
}

// The link that opens the Theme Builder of Vunor with our defaults.
const theme = readFileSync(join(docs, "styling/theme.md"), "utf8");
const [, opened = ""] = /theme-builder#theme=([\w-]+)/.exec(theme) ?? [];
const defaults = JSON.stringify(defaultAsVunorOptions);
if (Buffer.from(opened, "base64url").toString() !== defaults) {
  const right = Buffer.from(defaults).toString("base64url");
  report(
    "styling/theme.md",
    1,
    `the link to the Theme Builder has other defaults, right: ${right}`,
  );
}

const check = !process.argv.includes("--write");
if (!generated("api/index.md", indexOf(pages, exported), { check }) && check)
  report("api/index.md", 1, "its list of exports is out of date: run `pnpm docs:api --write`");

const shown = problems
  .filter(({ page }) => asked(page))
  .toSorted((a, b) => byName(a.page, b.page) || a.line - b.line);
for (const { page, line, text } of shown) console.log(`docs/${page}:${line} ${text}`);
const counts = Map.groupBy(shown, ({ page }) => relative("api", page));
console.log(
  `${pairs.flatMap(({ compared }) => compared).length} signatures of ${pages.length} pages, ` +
    `${shown.length} problems` +
    (counts.size
      ? ` (${[...counts].map(([page, list]) => `${page} ${list.length}`).join(", ")})`
      : "") +
    `, ${((performance.now() - started) / 1000).toFixed(1)} s.`,
);
process.exitCode = shown.length ? 1 : 0;
