// Type-checks the built declarations of every published package the way an app
// with `skipLibCheck: false` does. An unresolved name in them is `any` in an app
// with `skipLibCheck: true`, and no other check reads `dist`. Run it after a build.
import { existsSync, globSync, readFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

/**
 * Errors to accept. `AtscriptMetadata` is a global that the `atscript.d.ts` an
 * app generates (`asc -f dts`) declares.
 */
const KNOWN = [
  "@atscript/moost-ui-presets: Cannot find name 'AtscriptMetadata'.",
  "@atscript/moost-wf: Cannot find name 'AtscriptMetadata'.",
  "@atscript/ui: Cannot find name 'AtscriptMetadata'.",
];

const MODES = {
  bundler: {
    module: ts.ModuleKind.Preserve,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
  },
  nodenext: {
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
  },
};

const root = fileURLToPath(new URL("..", import.meta.url));
const failures = [];
const seenKnown = new Set();

const packages = globSync("packages/*/package.json", { cwd: root })
  .toSorted()
  .map((path) => {
    const pkg = JSON.parse(readFileSync(join(root, path), "utf8"));
    return {
      name: pkg.name,
      isPublished: !pkg.private || !!pkg.publishConfig,
      exports: pkg.exports,
      dir: join(root, path, ".."),
    };
  })
  // Also those that are private until their first release.
  .filter((pkg) => pkg.isPublished);

const files = packages.flatMap((pkg) => {
  // Not `src/**/*.as.d.ts`: those come from the typecheck, not from the build.
  const entries = Object.values(pkg.exports)
    // One for each format, or one for both.
    .flatMap((entry) => [entry.types, entry.import?.types, entry.require?.types])
    .filter((entry) => entry?.startsWith("./dist/"));
  if (entries.length === 0) failures.push(`${pkg.name}: no declarations found in its exports`);
  return entries.map((entry) => join(pkg.dir, entry));
});
for (const file of files) {
  if (!existsSync(file)) failures.push(`${relative(root, file)} is missing: build first`);
}

/** The published package whose `dist` holds the file. */
const ownerOf = (fileName) =>
  packages.find((pkg) => fileName.startsWith(join(pkg.dir, "dist").split(sep).join("/") + "/"));

for (const [mode, options] of Object.entries(MODES)) {
  const program = ts.createProgram(files, {
    ...options,
    target: ts.ScriptTarget.ESNext,
    lib: ["lib.es2023.d.ts", "lib.dom.d.ts", "lib.dom.iterable.d.ts"],
    types: [],
    strict: true,
    noEmit: true,
    skipLibCheck: false,
  });
  let ignored = 0;
  for (const { file, start, code, messageText } of ts.getPreEmitDiagnostics(program)) {
    const owner = file && ownerOf(file.fileName);
    if (file && !owner) {
      ignored++;
      continue;
    }
    const message = ts.flattenDiagnosticMessageText(messageText, " ");
    const known = `${owner?.name}: ${message}`;
    if (KNOWN.includes(known)) {
      seenKnown.add(known);
      continue;
    }
    const line = file ? file.getLineAndCharacterOfPosition(start).line + 1 : 0;
    failures.push(
      `${file ? `${relative(root, file.fileName)}:${line}` : "options"} (${mode}) TS${code}: ${message}`,
    );
  }
  console.log(`${mode}: ignored ${ignored} errors in third-party declarations`);
}
for (const known of KNOWN) {
  if (!seenKnown.has(known)) failures.push(`no longer an error, remove it from KNOWN: ${known}`);
}

if (failures.length > 0) {
  console.error(failures.join("\n"));
  console.error(`\n${failures.length} errors in the built declarations`);
  process.exit(1);
}
console.log(`No new errors in the declarations of ${packages.length} packages`);
