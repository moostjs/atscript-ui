// The types of the pictures. `forms/arrays#Order` is the type `Order` as it stands on the page
// `docs/forms/arrays.md`, so that a picture always shows what the code beside it makes. `forms/choices#tags`
// is a field in an example without a type around it, and `shop/order#Order` a type of the shop.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { blocksOf } from "../scripts/pages.mjs";
import { pictures } from "./pictures.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const out = join(here, "from-docs");

const declares = (name) => new RegExp(`^export (?:interface|type) ${name}\\b`, "m");
const hasField = (name) => new RegExp(`^${name}\\??:`, "m");
const isFields = (code) => !/^export /m.test(code);

const typesOf = ({ props, steps = [] }) => [props?.type ?? [], ...steps.map(typesOf)].flat();

/** Writes the types of all pictures to `from-docs/`, and an index of them that Vite can load. */
export function writeTypes() {
  const names = [...new Set(Object.values(pictures).flatMap(typesOf))];
  const written = new Map();
  /** The block with this type, as a file. Its imports lead to the page, else to the shop. */
  function write(page, name) {
    const blocks = blocksOf(`${page}.md`).filter(({ lang }) => lang === "atscript");
    const index = blocks.findIndex(({ code }) =>
      isFields(code) ? hasField(name).test(code) : declares(name).test(code),
    );
    if (index < 0) return undefined;
    const file = `${page.replaceAll("/", "-")}-${index + 1}`;
    if (written.has(file)) return written.get(file);
    const { code } = blocks[index];
    const type = isFields(code) ? "Fields" : undefined;
    const found = { file, type };
    written.set(file, found);
    const text = code
      .replaceAll("'/api/customers'", "'/api/docs/customers'")
      .replace(/import \{ (\w+)[^}]*\} from '\.\/([^']+)'/g, (line, imported, path) =>
        line.replace(`./${path}`, `./${write(page, imported)?.file ?? `../shop/${path}`}`),
      );
    const whole = type ? `export interface ${type} {\n${text}\n}\n` : `${text}\n`;
    keep(`${file}.as`, whole);
    return found;
  }
  mkdirSync(out, { recursive: true });
  const lines = names.map((name) => {
    const [page, type] = name.split("#");
    if (page.startsWith("shop/")) return line(name, `../${page}.as`, type);
    const found = write(page, type);
    if (!found) throw new Error(`${page}.md has no type or field ${type}`);
    return line(name, `./${found.file}.as`, found.type ?? type);
  });
  keep("index.ts", `export const types = {\n${lines.join("\n")}\n};\n`);
}

const line = (name, file, type) => `  "${name}": async () => (await import("${file}")).${type},`;

/** A file that is written anew is compiled anew. */
function keep(file, text) {
  const path = join(out, file);
  try {
    if (readFileSync(path, "utf8") === text) return;
  } catch {}
  rmSync(`${path}.d.ts`, { force: true });
  writeFileSync(path, text);
}

// By itself for the typecheck, which reads them also where no picture was made yet.
if (process.argv[1] === fileURLToPath(import.meta.url)) writeTypes();
