// Checks the packages the way a new app gets them: packs them, installs the tarballs with npm in a
// temporary folder, and uses their published files alone. Run it after a build, before a release:
// `pnpm check:packed`. It needs the npm registry, and Chromium (`pnpm test:e2e:install`).
//
// `--tarballs <folder>`: checks these instead, such as those of the last release.
// `--keep`: leaves the temporary folder there.
import { execFile, spawn } from "node:child_process";
import {
  cpSync,
  existsSync,
  globSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs, promisify } from "node:util";
import { chromium } from "@playwright/test";

/** Failures to accept, until what they name is changed. */
const KNOWN = [
  // `vunor` is ESM only.
  "@atscript/ui-styles: Package subpath './theme' is not defined by \"exports\"",
];

const run = promisify(execFile);
const root = fileURLToPath(new URL("..", import.meta.url));
const { values: options } = parseArgs({
  options: { tarballs: { type: "string" }, keep: { type: "boolean" } },
});
const app = realpathSync(mkdtempSync(join(tmpdir(), "atscript-ui-packed-")));
process.once("SIGINT", () => process.exit(130));
process.once("exit", () => {
  if (options.keep) console.log(`kept: ${app}`);
  else rmSync(app, { recursive: true, force: true });
});
const inApp = { cwd: app, maxBuffer: 1 << 26 };
const failures = [];
const seenKnown = new Set();
/** Notes the lines that are not in {@link KNOWN}. */
function fail(text) {
  const lines = text.split("\n").filter((line) => {
    const known = KNOWN.find((each) => line.startsWith(each));
    if (known) seenKnown.add(known);
    return !known;
  });
  if (lines.length > 0) failures.push(lines.join("\n"));
}
const started = performance.now();
const say = (text) =>
  console.log(`${((performance.now() - started) / 1000).toFixed(0).padStart(3)}s  ${text}`);

/** Runs a check; what it throws is a failure, and the next one runs all the same. */
async function check(name, action) {
  const before = failures.length;
  try {
    await action();
  } catch (error) {
    fail(error.stdout?.trim() || error.message);
  }
  say(`${failures.length === before ? "ok    " : "FAILED"}  ${name}`);
}
const expect = (condition, text) => {
  if (!condition) fail(text);
};

/** Packs every published package as `pnpm publish` does. */
async function pack() {
  const folder = join(app, "tarballs");
  mkdirSync(folder);
  const dirs = globSync("packages/*/package.json", { cwd: root })
    .filter((path) => {
      const pkg = JSON.parse(readFileSync(join(root, path), "utf8"));
      return !pkg.private || pkg.publishConfig;
    })
    .map((path) => join(root, path, ".."));
  await Promise.all(
    dirs.map((cwd) => run("pnpm", ["pack", "--pack-destination", folder], { cwd })),
  );
  return folder;
}

/** What the workspace uses of a package from npm. */
function catalogRange(name) {
  const line = readFileSync(join(root, "pnpm-workspace.yaml"), "utf8")
    .split("\n")
    .find((text) => text.trim().replaceAll('"', "").startsWith(`${name}: `));
  if (!line) throw new Error(`${name} is not in the catalog of pnpm-workspace.yaml`);
  return line.slice(line.indexOf(": ") + 2).trim();
}

async function install(folder) {
  const tarballs = readdirSync(folder).filter((file) => file.endsWith(".tgz"));
  const names = tarballs.map((file) =>
    file.replace(/^atscript-(.+)-\d+\.\d+\..*$/, "@atscript/$1"),
  );
  const npm =
    `@atscript/core @atscript/typescript @atscript/db @atscript/db-client unplugin-atscript
    react react-dom @types/react @types/react-dom vue vue-tsc @vitejs/plugin-vue @unocss/reset
    typescript @types/node`.split(/\s+/);
  const dependencies = {
    ...Object.fromEntries(npm.map((name) => [name, catalogRange(name)])),
    // The workspace has its own build of Vite.
    vite: "^7",
    "@vitejs/plugin-react": "^5",
    qrcode: "^1.5.4",
    ...Object.fromEntries(names.map((name, i) => [name, `file:${join(folder, tarballs[i])}`])),
  };
  const pkg = { name: "packed-app", private: true, type: "module", dependencies };
  writeFileSync(join(app, "package.json"), JSON.stringify(pkg, null, 2));
  const args = ["install", "--ignore-scripts", "--no-audit", "--no-fund"];
  // From npm's cache in seconds; it may be too old for a new version of a dependency.
  await run("npm", [...args, "--prefer-offline"], inApp).catch(() => run("npm", args, inApp));
  return names;
}

/** The entries of the packages with code, types or styles, and the conditions of each. */
function entriesOf(names) {
  return names.flatMap((name) => {
    const dir = join(app, "node_modules", name);
    const pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    const ranges = JSON.stringify([pkg.dependencies, pkg.peerDependencies]);
    expect(!/workspace:|catalog:/.test(ranges), `${name}: a range of the workspace is left`);
    return Object.entries(pkg.exports).flatMap(([key, entry]) => {
      for (const file of filesOf(entry)) {
        expect(existsSync(join(dir, file)), `${name}: "${key}" names ${file}, which is missing`);
      }
      if (key === "./package.json") return [];
      const isCss = filesOf(entry).some((file) => file.endsWith(".css"));
      return { name: name + key.slice(1), isReact: name.includes("/react-"), isCss, dir, entry };
    });
  });
}
const filesOf = (entry) =>
  typeof entry === "string" ? [entry] : Object.values(entry).flatMap(filesOf);

/** Imports and requires every entry with Node, in a process of its own. */
async function checkRunTime(entries) {
  for (const { name, dir, entry } of entries.filter(({ isReact }) => isReact)) {
    for (const file of filesOf(entry).filter((path) => /\.[cm]js$/.test(path))) {
      const code = readFileSync(join(dir, file), "utf8");
      expect(code.startsWith('"use client"'), `${name}: no "use client" in ${file}`);
    }
  }
  const list = entries
    .filter(({ isCss }) => !isCss)
    .map(({ name, entry }) => ({ name, hasCjs: !!entry.require }));
  writeFileSync(
    join(app, "entries.mjs"),
    `import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const failed = [];
const namesOf = (m) =>
  Object.keys(m).filter((k) => !["__esModule", "module.exports"].includes(k)).sort().join();
for (const { name, hasCjs } of ${JSON.stringify(list)}) {
  try {
    const esm = await import(name);
    if (!hasCjs) continue;
    const cjs = require(name);
    // A default export alone is the module itself: its declaration has "export =".
    const isSame = namesOf(esm) === "default"
      ? typeof cjs === typeof esm.default && !cjs.default
      : namesOf(esm) === namesOf(cjs);
    if (!isSame) failed.push(name + ": ESM and CommonJS export other names");
  } catch (error) {
    failed.push(name + ": " + error.message.split("\\n")[0]);
  }
}
if (failed.length) { console.log(failed.join("\\n")); process.exit(1); }
process.exit(0);
`,
  );
  await run("node", ["entries.mjs"], inApp);
}

/** Every entry in a program of its own kind of importer; a namespace of type \`any\` is an error. */
async function checkTypes(entries, moduleResolution, extension) {
  const isCjs = extension === "cts";
  const code = entries.filter(({ entry, isCss }) => !isCss && (!isCjs || entry.require));
  const styles = entries.filter(({ isCss }) => isCss);
  const lines = code.flatMap(({ name }, i) => [
    isCjs ? `import m${i} = require("${name}");` : `import * as m${i} from "${name}";`,
    `export const a${i}: 0 extends 1 & typeof m${i} ? true : false = false;`,
  ]);
  const name = `types-${moduleResolution}-${extension}`;
  lines.push(...styles.map((entry) => `import "${entry.name}";`));
  writeFileSync(join(app, `${name}.${extension}`), lines.join("\n"));
  const module = moduleResolution === "bundler" ? "preserve" : moduleResolution;
  const tsconfig = `${name}.json`;
  writeTsconfig(tsconfig, { module, moduleResolution }, { files: [`${name}.${extension}`] });
  await run("npx", ["tsc", "-p", tsconfig], inApp);
}

function writeTsconfig(file, compilerOptions, files) {
  const common = {
    target: "es2023",
    lib: ["es2023", "dom", "dom.iterable"],
    types: ["node"],
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowSyntheticDefaultImports: true,
    // On by default since TypeScript 6: an import for its effect, as of styles, needs types too.
    noUncheckedSideEffectImports: true,
  };
  const content = { compilerOptions: { ...common, ...compilerOptions }, ...files };
  writeFileSync(join(app, file), JSON.stringify(content, null, 2));
}

const colorOf = (element) => getComputedStyle(element).backgroundColor;

/** The app in a browser: what it shows, its styles, a new row and the submit. */
async function checkPage(browser, url) {
  const page = await browser.newPage();
  const said = [];
  page.on("console", (message) => said.push(message.text()));
  page.on("pageerror", (error) => said.push(`error: ${error.message}`));
  page.setDefaultTimeout(5000);
  await page.goto(url);
  await page.getByRole("gridcell", { name: "Bolt" }).waitFor();
  await page.getByText("***").waitFor();
  await page.getByText("Phones", { exact: true }).waitFor();
  const add = page.getByRole("button", { name: "New phone" });
  await add.click();
  await page.keyboard.type("2");
  await page.getByRole("button", { name: "Remove phone" }).nth(1).waitFor();
  const submit = page.getByRole("button", { name: "Submit" });
  const colors = [await submit.evaluate(colorOf), await add.evaluate(colorOf)];
  expect(colors[0] !== colors[1], `${url}: the buttons have no styles`);
  await submit.click();
  await page.waitForTimeout(200);
  expect(said.join("\n") === "submitted Ann", `${url}: the console says ${JSON.stringify(said)}`);
  await page.close();
}

/** Serves the built app; resolves with its address and the process. */
function serve() {
  const vite = join(app, "node_modules/vite/bin/vite.js");
  // Another port when this one is taken; without colours, to read which.
  const args = [vite, "preview", "--host", "127.0.0.1", "--port", "4870"];
  const server = spawn(process.execPath, args, {
    cwd: app,
    env: { ...process.env, NO_COLOR: "1", FORCE_COLOR: "0" },
  });
  const address = new Promise((found, failed) => {
    server.stdout.on("data", (data) => {
      const match = /http:\/\/127\.0\.0\.1:\d+/.exec(String(data));
      if (match) found(match[0]);
    });
    server.once("exit", (code) => failed(new Error(`vite preview ended with ${code}`)));
  });
  return { server, address };
}

async function main() {
  const folder = options.tarballs ? resolve(options.tarballs) : await pack();
  const names = await install(folder);
  say(`installed ${names.length} packages`);
  const frameworks = ["react", "vue"].filter((name) => names.includes(`@atscript/${name}-table`));
  for (const part of ["both", ...frameworks]) {
    cpSync(join(root, "scripts/packed-app", part), app, { recursive: true });
  }

  const entries = entriesOf(names);
  await check(`${entries.length} entries at run time`, () => checkRunTime(entries));
  await check("types, bundler", () => checkTypes(entries, "bundler", "ts"));
  await check("types, node16, ESM", () => checkTypes(entries, "node16", "mts"));
  await check("types, node16, CommonJS", () => checkTypes(entries, "node16", "cts"));

  await check("build", () => run("npx", ["vite", "build"], inApp));
  await check("types of the app", async () => {
    writeTsconfig(
      "tsconfig.json",
      { module: "preserve", moduleResolution: "bundler", jsx: "react-jsx" },
      { include: ["src"] },
    );
    await run("npx", ["asc", "-f", "dts"], inApp);
    await run("npx", ["vue-tsc", "-p", "."], inApp);
  });
  for (const name of frameworks) {
    await check(`${name}: server render`, async () => {
      const source = globSync(`src/${name}/server.*`, { cwd: app })[0];
      const out = `server-${name}`;
      await run("npx", ["vite", "build", "--ssr", source, "--outDir", out], inApp);
      const { render } = await import(pathToFileURL(join(app, out, "server.js")).href);
      const html = await render();
      expect(html.includes("New phone"), `${name}: the server's HTML has no form`);
    });
  }

  const { server, address } = serve();
  try {
    const url = await address;
    const browser = await chromium.launch();
    try {
      for (const name of frameworks) {
        await check(`${name}: in Chromium`, () => checkPage(browser, `${url}/${name}.html`));
      }
    } finally {
      await browser.close();
    }
  } finally {
    server.kill();
  }
}

try {
  await main();
} catch (error) {
  failures.push(error.stderr?.trim() || error.stack);
}
for (const known of KNOWN) {
  if (!options.tarballs && !seenKnown.has(known)) {
    failures.push(`no longer a failure, remove it from KNOWN: ${known}`);
  }
}
if (failures.length > 0) {
  console.error(`\n${failures.join("\n")}\n\n${failures.length} failures`);
  process.exit(1);
}
say("the packed packages work in a new app");
