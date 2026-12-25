// The list "export → page" of `api/index.md`, from what `check-api.mjs` knows of pages and packages.
import { byName } from "./pages.mjs";

const HEADING = 1;
const SIGNATURE = 2;
const NAMED = 3;

const DECLARED =
  /^(?:export )?(?:declare )?(?:abstract )?(?:interface|type|class|function|const) (\w+)/gm;
const labelOf = (name) =>
  name.startsWith("vue-") ? "Vue" : name.startsWith("react-") ? "React" : undefined;

/** Where a page describes a name: at a heading, in a signature, or in its text alone. */
function placesOf({ page, lines, blocks }) {
  const address = `/${page.replace(/\.md$/, "")}`;
  const places = new Map();
  const add = (name, rank, id) => {
    if ((places.get(name)?.rank ?? Infinity) > rank)
      places.set(name, { rank, link: id ? `${address}#${id}` : address });
  };
  const inBlock = new Set();
  for (const { line, lines: inside } of blocks)
    for (let index = line - 1; index <= line + inside.length; index++) inBlock.add(index);
  let id;
  let forAdapters = false;
  lines.forEach((text, index) => {
    const block = blocks.find(({ line }) => line === index + 1);
    if (block?.lang === "typescript" && !block.words.includes("fragment") && !forAdapters)
      for (const [, name] of block.code.matchAll(DECLARED)) add(name, SIGNATURE, id);
    if (inBlock.has(index)) return;
    const [, marks, title, own] = /^(#{2,6}) (.*?)(?:\s*\{#([^}]+)\})?$/.exec(text) ?? [];
    if (marks) {
      id = own;
      if (marks === "##") forAdapters = title.startsWith("For adapters");
    }
    if (forAdapters) return;
    for (const [, code] of text.matchAll(/`([^`]+)`/g)) {
      const names = code.match(marks ? /^<?@?([A-Za-z_$][\w$]*)/ : /[A-Za-z_$][\w$]*/g);
      if (marks && names) add(names[1], HEADING, id);
      else for (const name of names ?? []) add(name, NAMED, id);
    }
  });
  return places;
}

/** One entry for each export; those that only an adapter needs are left out. */
export function indexOf(pages, exported) {
  const found = new Map();
  for (const page of pages) {
    if (!page.name) continue;
    for (const [name, place] of placesOf(page)) {
      if (!exported.get(page.name).has(name)) continue;
      const label = labelOf(page.name);
      const list = found.get(name) ?? [];
      const other = list.find((item) => item.package === page.name);
      if (!other) list.push({ ...place, label, package: page.name });
      else if (place.rank < other.rank) Object.assign(other, place);
      found.set(name, list);
    }
  }
  const letters = Map.groupBy([...found.keys()].toSorted(byName), (name) =>
    /[a-z]/i.exec(name)[0].toUpperCase(),
  );
  return [...letters]
    .map(([letter, names]) => {
      const entries = names.map((name) => entryOf(name, found.get(name)));
      return `### ${letter}\n\n${entries.join(" ·\n")}`;
    })
    .join("\n\n");
}

function entryOf(name, places) {
  // A package that hands on what another one describes only names it.
  const isDescribed = places.some(({ rank, label }) => rank < NAMED && !label);
  const some = places.filter(({ rank }) => rank < NAMED || !isDescribed);
  // Vue first, as everywhere in the docs.
  const best = [...Map.groupBy(some, ({ label }) => label).values()]
    .map((list) => list.toSorted((a, b) => a.rank - b.rank)[0])
    .toSorted((a, b) => byName(b.label ?? "", a.label ?? ""));
  if (best.length === 1) {
    const [{ link, label }] = best;
    return `[\`${name}\`](${link})${label ? ` (${label})` : ""}`;
  }
  const links = best.map(({ link, label, package: its }) => `[${label ?? its}](${link})`);
  return `\`${name}\` (${links.join(", ")})`;
}
