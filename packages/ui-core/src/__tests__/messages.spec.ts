import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const packages = join(dirname(fileURLToPath(import.meta.url)), "../../..");

/** The sources of a package, by path. */
function sourcesOf(name: string): [file: string, text: string][] {
  const src = join(packages, name, "src");
  return readdirSync(src, { recursive: true, encoding: "utf8" })
    .filter((file) => /(?<!\.spec|\.d)\.(ts|tsx|vue)$/.test(file) && !file.includes("__tests__"))
    .map((file) => [`${name}/src/${file}`, readFileSync(join(src, file), "utf8")]);
}

/** What `pattern` finds, each with its file. */
const found = (sources: [string, string][], pattern: RegExp) =>
  sources.flatMap(([file, text]) =>
    [...text.matchAll(pattern)].map((match) => `${file}: ${match[0]}`),
  );

// The core serves every framework: a message that names one of its packages sends the reader of
// another to the wrong place.
it.each(["ui-core", "ui-table", "ui"])("no message of %s names a framework's package", (name) => {
  const sources = sourcesOf(name);
  expect(sources.length).toBeGreaterThan(10);
  expect(found(sources, /["'`]\[(vue|react)-/g)).toEqual([]);
});

// So an app finds all of them in its console with one word.
describe("every message for a developer starts with [atscript-ui]", () => {
  const published = readdirSync(packages).filter((name) => !/^\.|demo|bench/.test(name));
  const sources = published.flatMap(sourcesOf);

  it("on the console", () => {
    // A call that only hands on (`...args`) has nothing of its own to say.
    const call =
      /console\.(?:log|info|warn|error)\((?!\s*(?:["'`]\[atscript-ui\] |\.\.\.)).{0,60}/g;
    expect(found(sources, call)).toEqual([]);
    expect(
      found(sources, /logger\.(?:info|warn|error)\((?!\s*["'`]\[atscript-ui\] ).{0,60}/g),
    ).toEqual([]);
  });

  it("in an error", () => {
    // What an action failed with is shown to the user; the cause stands behind a message of ours.
    const others = /table\/(actions|follow-link)\.ts|load-qr-code\.ts|use-atscript-wf\.ts/;
    const ours = sources.filter(([file]) => !others.test(file));
    const thrown = /new (?:Type|Range)?Error\(\s*["'`](?!\[atscript-ui\] ).{0,60}/g;
    expect(found(ours, thrown)).toEqual([]);
    // Written elsewhere, it could be anything.
    expect(found(ours, /new (?:Type|Range)?Error\(\s*[A-Z_]{2,}\b/g)).toEqual([]);
  });

  it("and with no other name", () => {
    expect(found(sources, /["'`]\[(?!atscript-ui\])[\w@/-]+\] .{0,40}/g)).toEqual([]);
  });
});
