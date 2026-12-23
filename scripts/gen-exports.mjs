import { globSync, readFileSync, writeFileSync } from "node:fs";
import { parse, resolve } from "node:path";
import { pathToFileURL } from "node:url";

function scan(pkgRoot) {
  const root = globSync("src/components/*.{vue,tsx}", { cwd: pkgRoot });
  const defaults = globSync("src/components/defaults/*.{vue,tsx}", { cwd: pkgRoot });
  const entries = {};
  const seen = new Map();
  for (const p of [...root, ...defaults].toSorted((a, b) => a.localeCompare(b))) {
    const { name } = parse(p);
    if (seen.has(name)) {
      throw new Error(`Naming collision for '${name}': ${seen.get(name)} vs ${p}`);
    }
    seen.set(name, p);
    entries[name] = p;
  }
  return entries;
}

export function getEntries(pkgRoot = process.cwd()) {
  return { index: "src/index.ts", ...scan(pkgRoot) };
}

function updatePackageJson(pkgRoot) {
  const pkgPath = resolve(pkgRoot, "package.json");
  const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
  const components = scan(pkgRoot);
  const barrel = pkg.exports["."];
  const hasCjs = typeof barrel === "object" && barrel !== null && "require" in barrel;
  // Types of their own for CommonJS: with one file for both, TypeScript refuses a `require`.
  const hasCjsTypes = hasCjs && typeof barrel.require === "object";
  const next = { ".": barrel };
  for (const name of Object.keys(components).toSorted()) {
    const file = `./dist/${name}`;
    next[`./${name}`] = hasCjsTypes
      ? {
          import: { types: `${file}.d.mts`, default: `${file}.mjs` },
          require: { types: `${file}.d.cts`, default: `${file}.cjs` },
        }
      : {
          types: `${file}.d.mts`,
          import: `${file}.mjs`,
          ...(hasCjs && { require: `${file}.cjs` }),
        };
  }
  for (const [k, v] of Object.entries(pkg.exports)) {
    if (k === "." || k.startsWith("./as-")) continue;
    next[k] = v;
  }
  if (JSON.stringify(pkg.exports) === JSON.stringify(next)) return false;
  pkg.exports = next;
  writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`);
  return true;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const changed = updatePackageJson(process.cwd());
  console.log(
    changed ? "package.json exports updated." : "package.json exports already up to date.",
  );
}
