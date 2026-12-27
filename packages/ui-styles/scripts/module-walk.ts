import { parseSync } from "rolldown/utils";

/** What a module takes from another one: the names as that one exports them, or all of it. */
export interface Link {
  id: string;
  names: readonly string[] | "*";
}

export interface ModuleLinks {
  links: Link[];
  /**
   * Of a module that does nothing but export what others have, such as the list of all defaults:
   * where each name comes from, and the modules it exports as a whole.
   */
  list?: { named: Map<string, Link>; whole: string[] };
}

interface Node {
  type: string;
  [key: string]: unknown;
}

const isNode = (value: unknown): value is Node =>
  typeof value === "object" && value !== null && typeof (value as Node).type === "string";

const sourceOf = (node: Node): string | undefined => {
  const source = node.source as Node | null | undefined;
  return typeof source?.value === "string" ? source.value : undefined;
};
const nameOf = (node: Node): string => (node.name ?? node.value) as string;
/** Gone in the built code: it takes nothing from the module it names. */
const isOfTypes = (node: Node): boolean =>
  node.importKind === "type" ||
  node.exportKind === "type" ||
  /^TS(Interface|TypeAlias)Declaration$/.test(node.type);

function importedNames(node: Node): string[] | "*" {
  const specifiers = (node.specifiers as Node[]).filter((one) => !isOfTypes(one));
  // `import "./x"` is there for what the module does.
  if ((node.specifiers as Node[]).length === 0) return "*";
  if (specifiers.some(({ type }) => type === "ImportNamespaceSpecifier")) return "*";
  return specifiers.map((one) =>
    one.type === "ImportDefaultSpecifier" ? "default" : nameOf(one.imported as Node),
  );
}

function dynamicImports(node: Node, found: string[] = []): string[] {
  const source = node.type === "ImportExpression" && sourceOf(node);
  if (source) found.push(source);
  for (const value of Object.values(node)) {
    for (const child of Array.isArray(value) ? value : [value]) {
      if (isNode(child)) dynamicImports(child, found);
    }
  }
  return found;
}

/**
 * Reads what a module takes from which others. What cannot be read exactly (`import * as x`, a
 * dynamic import, code that does not parse) is taken as a whole. `imported` has all modules the
 * bundler has found in it: none of them is left out. `resolve` gives the id of an import.
 */
export async function readModule(
  code: string | null,
  imported: readonly string[],
  resolve: (source: string) => Promise<string | undefined>,
): Promise<ModuleLinks> {
  const links: Link[] = [];
  const named = new Map<string, Link>();
  const whole: string[] = [];
  let isList = true;

  async function add(source: string, names: Link["names"]): Promise<string | undefined> {
    const id = await resolve(source);
    if (id !== undefined) links.push({ id, names });
    return id;
  }

  const { program, errors } = parseSync("module.ts", code ?? "", { lang: "ts" });
  const isRead = code !== null && errors.length === 0;
  for (const node of isRead ? (program.body as unknown as Node[]) : []) {
    if (isOfTypes(node)) continue;
    const source = sourceOf(node);
    if (node.type === "ExportNamedDeclaration" && source) {
      const specifiers = (node.specifiers as Node[]).filter((one) => !isOfTypes(one));
      const id = await add(
        source,
        specifiers.map((one) => nameOf(one.local as Node)),
      );
      if (id === undefined) continue;
      for (const one of specifiers) {
        named.set(nameOf(one.exported as Node), { id, names: [nameOf(one.local as Node)] });
      }
    } else if (node.type === "ExportAllDeclaration" && source) {
      const id = await add(source, "*");
      if (id === undefined) continue;
      if (node.exported) named.set(nameOf(node.exported as Node), { id, names: "*" });
      else whole.push(id);
    } else {
      isList = false;
      if (node.type === "ImportDeclaration") await add(source!, importedNames(node));
      else for (const one of dynamicImports(node)) await add(one, "*");
    }
  }

  const known = new Set(links.map(({ id }) => id));
  const missed = imported.filter((id) => !known.has(id));
  for (const id of missed) links.push({ id, names: "*" });
  const hasList = isRead && isList && missed.length === 0 && links.length > 0;
  return hasList ? { links, list: { named, whole } } : { links };
}

/**
 * The modules that `entry` needs, itself among them. Of a list only what is taken from it counts;
 * any other module counts with all that it imports. The walk does not go into those `isBoundary`
 * is true for.
 */
export function modulesOf(
  entry: string,
  modules: ReadonlyMap<string, ModuleLinks>,
  isBoundary: (id: string) => boolean,
): Set<string> {
  const reached = new Set<string>();
  const seen = new Set<string>();
  const stack: Link[] = [{ id: entry, names: "*" }];
  while (stack.length > 0) {
    const { id, names } = stack.pop()!;
    reached.add(id);
    const { links, list } = modules.get(id) ?? { links: [] };
    if (id !== entry && isBoundary(id)) continue;
    if (names === "*" || !list) {
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...links);
      continue;
    }
    for (const name of names) {
      const key = `${id}\0${name}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const from = list.named.get(name);
      if (from) stack.push(from);
      else if (list.whole.length > 0)
        stack.push(...list.whole.map((at) => ({ id: at, names: [name] })));
      // A name the list does not have: it is not read exactly.
      else stack.push({ id, names: "*" });
    }
  }
  return reached;
}
