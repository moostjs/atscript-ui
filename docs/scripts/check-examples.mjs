// Checks the examples of the docs and the skills against the built packages: `pnpm docs:examples`,
// after a build. Which blocks it takes, and what `fragment` means: `docs/README.md`.
import { spawnSync } from "node:child_process";
import { globSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "@atscript/core";
import dbPlugin from "@atscript/db/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";
import tsPlugin from "@atscript/typescript";
import { prepareFixtures } from "@atscript/typescript/test-utils";
import uiFnsPlugin from "@atscript/ui-fns/plugin";
import uiPlugin from "@atscript/ui/plugin";

const docs = fileURLToPath(new URL("..", import.meta.url));
const out = join(docs, ".examples");
const only = process.argv.slice(2);
const asked = (page) => !only.length || only.some((part) => page.includes(part));
const plugins = [dbPlugin(), uiPlugin(), uiFnsPlugin(), wfPlugin()];

// ── The blocks of a page ────────────────────────────────────

/** @typedef {{ lang: string, words: string[], line: number, code: string, framework?: string, page: string, near: string }} Block */

/** The examples of the home page are files of their own. They belong together like those of a page. */
const home = ".vitepress/theme/home/snippets/";

/** @returns {Block[]} */
function blocksOf(page) {
  const lines = readFileSync(join(docs, page), "utf8").split("\n");
  const [, own = /^\.\..*\/react[^/]*$/.test(page) ? "react" : undefined] =
    /^framework: (\w+)$/m.exec(lines.slice(0, 12).join("\n")) ?? [];
  const blocks = [];
  const containers = [];
  let block;
  lines.forEach((text, index) => {
    const [, indent, ticks, lang, info = ""] = /^(\s*)(`{3,})(\w*)(.*)$/.exec(text) ?? [];
    if (block) {
      if (ticks && !lang && ticks.length >= block.ticks) block = undefined;
      else block.lines.push(text.slice(block.indent));
      return;
    }
    if (ticks) {
      const framework = containers.findLast((name) => name === "vue" || name === "react") ?? own;
      const words = info.trim().split(/\s+/);
      const near = page.startsWith(home) ? home : page;
      block = { page, near, lang, words, framework, line: index + 1, lines: [] };
      Object.assign(block, { ticks: ticks.length, indent: indent.length });
      blocks.push(block);
      return;
    }
    const [, name] = /^:{3,}\s*(\w*)/.exec(text) ?? [];
    if (name) containers.push(name);
    else if (name === "") containers.pop();
  });
  return blocks.map((b) => ({ ...b, code: b.lines.join("\n") }));
}

function ofDocs(block) {
  return !block.page.startsWith("..");
}

/** An example that has to compile. What else a page shows is there to be read. */
function isExample({ lang, words, framework, code }) {
  if (words.includes("fragment")) return false;
  if (lang === "vue") return code.includes("<script setup");
  return framework === "react" && (lang === "tsx" || lang === "ts");
}

const byName = (a, b) => a.localeCompare(b);
const pages = [
  ...globSync("**/*.md", { cwd: docs, exclude: ["node_modules/**", ".vitepress/**"] }).filter(
    (page) => page !== "README.md",
  ),
  ...globSync(`${home}*.md`, { cwd: docs }),
  // What agents read.
  ...globSync("../skills/*/**/*.md", { cwd: docs }),
].toSorted(byName);
const all = pages.flatMap(blocksOf);
// The Vue examples of the skills leave out what the page around them says.
const examples = all.filter(
  (block) =>
    isExample(block) && asked(block.page) && (ofDocs(block) || block.framework === "react"),
);

// ── What an example imports ─────────────────────────────────

const slug = (page) => page.replace(/^\.(?:\.|vitepress)\/|\.md$/g, "").replaceAll("/", "-");
const fileOf = (block) => {
  const ext = { atscript: "as", typescript: "ts" }[block.lang] ?? block.lang;
  return `${slug(block.page)}.L${block.line}.${ext}`;
};
const written = new Map();
const problems = [];
const stubs = new Set();
const unknownTypes = new Set();

const declares = {
  atscript: (code, name) => new RegExp(`^export (?:interface|type) ${name}\\b`, "m").test(code),
  code: (code, name) =>
    new RegExp(`^export (?:async )?(?:function|const|class|interface|type) ${name}\\b`, "m").test(
      code,
    ),
};

/** The nearest block of the page that declares all the names, else one of another page. */
function declaring(block, names, kind) {
  const fits = (other) =>
    other !== block &&
    !other.words.includes("fragment") &&
    (kind === "atscript"
      ? other.lang === "atscript"
      : ["ts", "tsx"].includes(other.lang) && other.framework === block.framework) &&
    names.every((name) => declares[kind](other.code, name));
  const near = all.filter((other) => other.near === block.near && fits(other));
  near.sort((a, b) => Math.abs(a.line - block.line) - Math.abs(b.line - block.line));
  return (
    near[0] ??
    (kind === "atscript"
      ? all.find((other) => ofDocs(other) === ofDocs(block) && fits(other))
      : undefined)
  );
}

const IMPORT = /(import\s+(type\s+)?([^"';]*?)\s*from\s*)(["'])((?:\.|@\/)[^"']*)\4/g;

function namesIn(clause) {
  const [, listed = ""] = /\{([^}]*)\}/.exec(clause) ?? [];
  const named = listed
    .split(",")
    .map(
      (name) =>
        name
          .trim()
          .replace(/^type\s+/, "")
          .split(/\s+as\s+/)[0],
    )
    .filter(Boolean);
  const [, defaultName] = /^\s*(\w+)/.exec(clause) ?? [];
  return { named, defaultName };
}

/** Writes a block as a module, with the paths of its imports made those of the files here. */
function write(block) {
  if (written.has(block)) return written.get(block);
  const file = fileOf(block);
  written.set(block, file);
  const code = block.code.replace(IMPORT, (whole, start, _type, clause, quote, path) => {
    const { named, defaultName } = namesIn(clause);
    const to = (target) => `${start}${quote}./${target}${quote}`;
    // `x.as.js`: the types compiled ahead of the bundler.
    const [type, compiled = ""] = /\.as(\.js)?$/.exec(path) ?? [];
    if (block.lang === "atscript" || type) {
      const target = declaring(block, named, "atscript");
      const ending = block.lang === "atscript" ? "" : `.as${compiled}`;
      if (target) return to(write(target).replace(/\.as$/, ending));
      problems.push(`${block.page}:${block.line} no page has the type ${named.join(", ")}`);
      return whole;
    }
    if (path.endsWith(".vue")) {
      const target = all.find(
        (other) =>
          other.near === block.near &&
          isExample(other) &&
          other !== block &&
          other.code.startsWith("<!-- ") &&
          other.code.split("\n", 1)[0].includes(basename(path)),
      );
      if (target) return to(write(target));
    }
    const target = named.length && !defaultName && declaring(block, named, "code");
    if (target) return to(write(target).replace(/\.tsx?$/, ""));
    return to(stub(path, named, defaultName));
  });
  writeFileSync(join(out, file), code);
  return file;
}

/** A module of the reader's app that no page shows: everything in it is `any`. */
const stubbed = new Map();
function stub(path, named, defaultName) {
  const name = `stub-${path.replace(/[^\w]+/g, "-")}`;
  const names = stubbed.get(name) ?? new Set();
  stubbed.set(name, names);
  for (const item of named) names.add(item);
  if (defaultName) names.add("default");
  stubs.add(path);
  const lines = [...names].map((item) =>
    item === "default"
      ? "declare const value: any;\nexport default value;"
      : `export declare const ${item}: any;\nexport type ${item} = any;`,
  );
  writeFileSync(join(out, `${name}.ts`), `${lines.join("\n")}\n`);
  return name;
}

// ── The `.as` examples ──────────────────────────────────────

/**
 * Compiles every `atscript` block, one file each. Lines without a type around them are put into one,
 * and a type that another block of the page declares is imported from there.
 */
async function checkTypes() {
  const dir = join(out, "types");
  mkdirSync(dir, { recursive: true });
  const files = new Map();
  for (const block of all) {
    if (block.lang !== "atscript" || block.words.includes("fragment")) continue;
    files.set(basename(fileOf(block)), { block, imports: new Map(), hidden: new Set() });
  }
  const texts = new Map();
  for (const [file, { block }] of files) {
    const code = block.code.replace(/^import .*$/gm, "");
    const last = code.split("\n").findLast((line) => /^\s*[^\s/]/.test(line)) ?? "";
    const whole = /^\s*(?:export\s+)?(?:interface|type|annotate)\b/m.test(code);
    // On the first line: the lines of a message stay those of the page.
    const end = /^\s*@/.test(last) ? "\n field: string }" : "\n}";
    texts.set(file, whole ? code : `export interface Example { ${code}${end}`);
  }
  let messages;
  let known;
  // Again with the types that were missing; a type found may need another one.
  for (let found = true; found;) {
    found = false;
    for (const [file, { imports }] of files) {
      const lines = [...imports].map(([name, from]) => `import { ${name} } from './${from}'; `);
      writeFileSync(join(dir, file), lines.join("") + texts.get(file));
    }
    const repo = await build({
      rootDir: dir,
      plugins: [tsPlugin(), ...plugins],
      include: ["**/*.as"],
    });
    const [first] = files.keys();
    known = repo.getDoc(pathToFileURL(join(dir, first)).href).config.annotations;
    messages = await repo.diagnostics();
    for (const [id, list] of messages) {
      const { block, imports, hidden } = files.get(basename(id));
      for (const { message } of list) {
        const [, name] = /^Unknown identifier "(\w+)"/.exec(message) ?? [];
        if (!name || imports.has(name) || hidden.has(name)) continue;
        const target = declaring(block, [name], "atscript");
        if (target?.near === block.near) imports.set(name, fileOf(target).replace(/\.as$/, ""));
        else hidden.add(name);
        found ||= imports.has(name);
      }
    }
  }
  for (const [id, list] of messages) {
    const { block, hidden } = files.get(basename(id));
    if (!asked(block.page)) continue;
    for (const name of hidden) unknownTypes.add(name);
    for (const { severity, message, range } of list) {
      if (severity !== 1) continue;
      if (hidden.size && /^Unknown |does not exist on|is not a field of/.test(message)) continue;
      const line = block.line + range.start.line + 1;
      problems.push(`${join("docs", block.page)}:${line} ${message}`);
    }
  }
  checkNames(known);
  return files.size;
}

/** Annotations named in the text: those of the plugins, or of an app that adds its own. */
function checkNames(known) {
  const own = /^ui\.form\.(fn\.)?tab\b/;
  const name = /(?<![\w/])@((?:db|emit|expect|meta|normalize|ui|wf)(?:\.[a-zA-Z]\w*)+)(?![\w/-])/g;
  for (const page of pages.filter(asked)) {
    const lines = readFileSync(join(docs, page), "utf8").split("\n");
    lines.forEach((line, index) => {
      for (const [, path] of line.matchAll(name)) {
        if (own.test(path) || path.split(".").reduce((tree, key) => tree?.[key], known)) continue;
        problems.push(`${join("docs", page)}:${index + 1} no annotation @${path}`);
      }
    });
  }
}

// ── The check ───────────────────────────────────────────────

const started = performance.now();
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const block of examples) write(block);
const types = await checkTypes();

try {
  await prepareFixtures({
    rootDir: out,
    plugins,
    formats: ["dts"],
  });
} catch (error) {
  problems.push(`a type of the examples does not compile: ${error.message}`);
}
writeFileSync(
  join(out, "env.d.ts"),
  '/// <reference types="vite/client" />\ndeclare module "virtual:uno.css";\n',
);
writeFileSync(
  join(out, "tsconfig.json"),
  JSON.stringify({
    compilerOptions: {
      target: "esnext",
      lib: ["es2023", "dom", "dom.iterable"],
      module: "preserve",
      moduleResolution: "bundler",
      jsx: "react-jsx",
      strict: true,
      noEmit: true,
      skipLibCheck: true,
      esModuleInterop: true,
      types: ["node"],
    },
    // By name: a folder with a dot is left out of a pattern.
    files: ["*.d.ts", "*.ts", "*.tsx", "*.vue"].flatMap((pattern) =>
      globSync(pattern, { cwd: out }),
    ),
  }),
);
const tool = join(docs, "node_modules/.bin/vue-tsc");
const { stdout } = spawnSync(tool, ["-p", out, "--pretty", "false"], {
  cwd: out,
  encoding: "utf8",
  maxBuffer: 1 << 28,
});
const pageOf = new Map([...written].map(([block, file]) => [file, block]));
for (const line of stdout.split("\n")) {
  const [, file, at, column, message] = /^(.+?)\((\d+),(\d+)\): error (.*)$/.exec(line) ?? [];
  if (line.startsWith("error ")) problems.push(line);
  if (!file) {
    // The rest of a message of several lines.
    if (/^\s+\S/.test(line)) problems.push(`    ${line.trim()}`);
    continue;
  }
  const block = pageOf.get(basename(file));
  problems.push(
    block
      ? `${join("docs", block.page)}:${block.line + Number(at)}:${column} ${message}`
      : `${relativeToDocs(file)}:${at} ${message}`,
  );
}

function relativeToDocs(file) {
  return join(basename(dirname(file)), basename(file));
}

const count = (framework) =>
  examples.filter((block) => (block.lang === "vue" ? "vue" : block.framework) === framework).length;
console.log(problems.join("\n"));
console.log(
  `${types} \`.as\` examples, ${count("react")} for React and ${count("vue")} for Vue, ` +
    `${problems.filter((line) => !line.startsWith("    ")).length} problems, ` +
    `${((performance.now() - started) / 1000).toFixed(1)} s.` +
    (stubs.size
      ? ` Not shown on the pages, so \`any\`: ${[...stubs].toSorted(byName).join(", ")}.`
      : "") +
    (unknownTypes.size
      ? ` Types not shown: ${[...unknownTypes].toSorted(byName).join(", ")}.`
      : ""),
);
if (!problems.length) rmSync(out, { recursive: true, force: true });
process.exitCode = problems.length ? 1 : 0;
