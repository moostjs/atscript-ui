// Checks the links to the site after `pnpm docs:build`: those of its pages, and those of this repo that
// name `https://ui.atscript.dev/…`. `pnpm docs:links ../aoothjs` looks at other folders too.
import { spawnSync } from "node:child_process";
import { existsSync, globSync, readFileSync, statSync } from "node:fs";
import { join, posix, relative, resolve } from "node:path";
import { movedHeadings, movedTo } from "../.vitepress/moved-headings.ts";
import { blocksOf, docs } from "./pages.mjs";

const SITE = "https://ui.atscript.dev";
const dist = join(docs, ".vitepress/dist");
if (!existsSync(join(dist, "index.html")))
  throw new Error("No built site: run `pnpm docs:build` first.");

const problems = new Set();
let links = 0;

// ── Where a link leads ──────────────────────────────────────

const headings = new Map();
/** The ids of a page; `undefined` when there is no such page. */
function idsOf(path) {
  if (!headings.has(path)) {
    const file = [`${path}.html`, join(path, "index.html")].find((name) =>
      existsSync(join(dist, name)),
    );
    const html = file && readFileSync(join(dist, file), "utf8");
    const ids = html && [...html.matchAll(/\sid="([^"]+)"/g)].map(([, id]) => id);
    headings.set(path, ids && new Set(ids));
  }
  return headings.get(path);
}

const redirects = readFileSync(join(docs, "public/_redirects"), "utf8")
  .split("\n")
  .map((line) => line.replace(/#.*/, "").trim().split(/\s+/))
  .filter(([from]) => from);

function redirected(path) {
  for (const [from, to] of redirects) {
    if (from === path) return to;
    if (from.endsWith("/*") && `${path}/`.startsWith(from.slice(0, -1))) {
      return to.replace(":splat", path.slice(from.length - 1));
    }
  }
  return undefined;
}

/** What is wrong with an address of the site; `undefined` when a reader gets there. */
function wrong(address, steps = 0) {
  if (steps > 5) return "leads in a circle";
  const { origin, pathname, hash } = new URL(address, SITE);
  if (origin !== SITE) return undefined;
  const path = decodeURI(pathname).replace(/(?:index)?(?:\.html)?$/, "");
  if (/\.\w+$/.test(path)) return existsSync(join(dist, path)) ? undefined : "no such file";
  const name = path.replace(/(.)\/$/, "$1");
  const ids = idsOf(name);
  if (!ids) {
    const target = redirected(name) ?? redirected(path);
    if (!target) return "no such page";
    return wrong(target.includes("#") ? target : target + hash, steps + 1);
  }
  const id = decodeURIComponent(hash.slice(1));
  if (!id || ids.has(id)) return undefined;
  const target = movedTo(name, id) ?? movedTo(`${name}/`, id);
  return target ? wrong(target, steps + 1) : "no such heading";
}

const known = new Map();
function check(from, address) {
  links++;
  if (!known.has(address)) known.set(address, wrong(address));
  if (known.get(address))
    problems.add(`${from} ${address.replace(SITE, "")} ${known.get(address)}`);
}

// ── The links of the pages ──────────────────────────────────

const pages = globSync("**/*.html", { cwd: dist }).filter((page) => page !== "404.html");
const isLink = (href) =>
  /^(?:[./#]|https:\/\/ui\.atscript\.dev)/.test(href) && !href.startsWith("//");
for (const page of pages) {
  const source = page.replace(/\.html$/, ".md");
  const base = `${SITE}/${page.replace(/(^|\/)index\.html$/, "$1").replace(/\.html$/, "")}`;
  const seen = new Set();
  // In the text, for the line. Of a link that follows the framework the page has one half only.
  const code = new Set(
    blocksOf(source).flatMap(({ line, lines }) => lines.map((_, index) => line + index)),
  );
  const text = readFileSync(join(docs, source), "utf8").split("\n");
  text.forEach((line, index) => {
    if (code.has(index)) return;
    for (const [, inline, reference] of line.matchAll(/\]\(<?([^\s)>]+)|^\[[^\]]+\]:\s*(\S+)/g)) {
      const href = inline ?? reference;
      if (!isLink(href)) continue;
      const address = new URL(href.replace(/\.md(?=#|$)/, ""), base).href;
      seen.add(address);
      check(`docs/${source}:${index + 1}`, address);
    }
  });
  // What the theme and the components add.
  const html = readFileSync(join(dist, page), "utf8");
  // A container in another one closes both, when the outer one has no colon more.
  if (/<p>:{3,}/.test(html)) problems.add(`docs/${source} shows a ":::" of a container`);
  for (const [, href] of html.matchAll(/<a\s[^>]*?href="([^"]*)"/g)) {
    if (!isLink(href)) continue;
    const address = new URL(href.replaceAll("&amp;", "&"), base).href;
    if (!seen.has(address)) check(`docs/${source}`, address);
    seen.add(address);
  }
}

// ── The links of the skills, the READMEs, the sources, and of other folders ──

for (const folder of [join(docs, ".."), ...process.argv.slice(2).map((path) => resolve(path))]) {
  const args = [
    "grep",
    "--untracked",
    "-nI",
    `${SITE}/`,
    "--",
    ".",
    ":!*CHANGELOG*",
    ":!docs/*.md",
  ];
  if (folder !== join(docs, "..")) args.pop();
  const { stdout, stderr, status } = spawnSync("git", args, {
    cwd: folder,
    encoding: "utf8",
    maxBuffer: 1 << 28,
  });
  if (status > 1) throw new Error(`${folder}: ${stderr}`);
  for (const line of stdout.split("\n")) {
    const [, file, at, text] = /^(.+?):(\d+):(.*)$/.exec(line) ?? [];
    if (!file) continue;
    for (const [address] of text.matchAll(/https:\/\/ui\.atscript\.dev\/[^\s"'`)<>\]\\|]*/g)) {
      // `${path}`, `…`: no address yet.
      if (/[${}*…]/.test(address)) continue;
      check(
        `${posix.join(relative(join(docs, ".."), folder), file)}:${at}`,
        address.replace(/[.,;:]+$/, ""),
      );
    }
  }
}

// ── The two maps ────────────────────────────────────────────

for (const [from, to] of Object.entries(movedHeadings)) {
  const [page, id] = from.split("#");
  const ids = idsOf(page.replace(/(.)\/$/, "$1"));
  const at = `docs/.vitepress/moved-headings.ts ${from}`;
  if (!id || !ids)
    problems.add(`${at} no such page: \`_redirects\` leads to a new one, which has the entry`);
  if (ids?.has(id))
    problems.add(`${at} the heading is still on the page, so the entry is not used`);
  if (wrong(to)) problems.add(`${at} → ${to} ${wrong(to)}`);
}
for (const [from, to] of redirects) {
  const at = `docs/public/_redirects ${from}`;
  if (idsOf(from)) problems.add(`${at} the page is still there, so the entry is not used`);
  if (wrong(to.replace(/:splat.*/, ""))) problems.add(`${at} → ${to} ${wrong(to)}`);
}

const built = statSync(join(dist, "index.html")).mtimeMs;
const later = pages
  .map((page) => page.replace(/\.html$/, ".md"))
  .filter((page) => statSync(join(docs, page)).mtimeMs > built);
if (later.length) console.log(`Changed since the build, so build again: ${later.join(", ")}`);
if (problems.size) console.log([...problems].join("\n"));
console.log(
  `${links} links of ${pages.length} pages and of the sources, ${problems.size} problems.`,
);
process.exitCode = problems.size ? 1 : 0;
