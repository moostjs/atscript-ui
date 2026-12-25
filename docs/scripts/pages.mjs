// The pages of the docs and their code blocks, for the checks in this folder.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

export const docs = fileURLToPath(new URL("..", import.meta.url));

/** The examples of the home page are files of their own. They belong together like those of a page. */
export const home = ".vitepress/theme/home/snippets/";

export const byName = (a, b) => a.localeCompare(b);

/** @typedef {{ lang: string, words: string[], line: number, code: string, framework?: string, page: string, near: string }} Block */

/** @returns {Block[]} */
export function blocksOf(page) {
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
