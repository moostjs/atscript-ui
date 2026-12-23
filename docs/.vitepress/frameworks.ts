// The Vue / React switch, the part that runs while the site is built: the `::: vue` and
// `::: react` blocks, the pages of one framework, the sidebar, the search and `llms.txt`.
// The part in the browser is `theme/framework.ts`. How to write a page: `docs/README.md`.
import { existsSync, readFileSync } from "node:fs";
import container from "markdown-it-container";
import type { DefaultTheme, HeadConfig, MarkdownRenderer, PageData } from "vitepress";

export type Framework = "vue" | "react";

const NAMES: Record<Framework, string> = { vue: "Vue", react: "React" };
const FRAMEWORKS = Object.keys(NAMES) as Framework[];

/** Pages of Vue alone as long as they have no React examples, by the start of their path. */
const VUE_ONLY = ["tables/", "api/vue-table"];

/** What the browser gets to know of a page, in its frontmatter. */
export interface FrameworkFrontmatter {
  /** The page is about this framework alone. */
  framework?: Framework;
  /** The page on the same subject for the other one. */
  counterpart?: string;
  /** The blocks of one framework and the headings in them, by id. Collected here. */
  variants?: Record<string, Framework>;
}

// ── Blocks ──────────────────────────────────────────────────

/** `::: vue` and `::: react`: both are in the page, and the switch shows one. */
export function frameworkBlocks(md: MarkdownRenderer): void {
  for (const framework of FRAMEWORKS) {
    md.use(container, framework, {
      render: (tokens: Token[], index: number) => {
        const { nesting, attrs } = tokens[index]!;
        if (nesting < 0) return `</div><!--/variant-->\n`;
        const id = attrs?.find(([name]) => name === "id")?.[1] ?? "";
        return (
          `<div id="${id}" class="variant variant-${framework}">` +
          `<p class="variant-label">${NAMES[framework]}</p>\n`
        );
      },
    });
  }
  md.core.ruler.push("framework_links", (state) => followLinks(state.tokens, state.env));
  // After the plugin that gives the headings their ids.
  md.core.ruler.push("framework_variants", (state) => {
    const variants: Record<string, Framework> = {};
    let section = "";
    let inside: Framework | undefined;
    for (const token of state.tokens as Token[]) {
      const [, framework, end] = /^container_(vue|react)_(open|close)$/.exec(token.type) ?? [];
      if (framework) {
        inside = end === "open" ? (framework as Framework) : undefined;
        if (inside) {
          const id = freeId(`${section || "top"}-${inside}`, variants);
          variants[id] = inside;
          token.attrSet("id", id);
        }
      } else if (token.type === "fence") {
        const [, lang] = /^(vue|tsx|jsx)\b/.exec(token.info) ?? [];
        const path = state.env.relativePath as string | undefined;
        if (lang && !inside && path && !frameworkOf(path, state.env.frontmatter ?? {})) {
          throw new Error(
            `${path}: the \`${lang}\` example in "#${section}" is for one framework: ` +
              "put it into a `::: vue` or `::: react` block.",
          );
        }
      } else if (token.type === "heading_open") {
        const id = token.attrGet("id")!;
        if (!inside) {
          section = id;
          continue;
        }
        variants[id] = inside;
        // Hidden, it has no id: the outline of the page takes the headings that have one.
        token.attrs = token.attrs!.filter(([name]) => name !== "id");
        token.attrSet(":id", `$framework === '${other(inside)}' ? undefined : '${id}'`);
      }
    }
    if (Object.keys(variants).length > 0) {
      state.env.frontmatter = { ...state.env.frontmatter, variants };
    }
  });
}

interface PageEnv {
  path?: string;
  relativePath?: string;
  frontmatter?: FrameworkFrontmatter;
}

/**
 * A link of shared text to a page that has a counterpart leads to the one of the reader's
 * framework. A link to the page of the other framework would switch the site: an error.
 */
function followLinks(tokens: Token[], { path, relativePath, frontmatter }: PageEnv): void {
  if (!path || !relativePath) return;
  const srcDir = path.slice(0, -relativePath.length - 1);
  let framework = frameworkOf(relativePath, frontmatter ?? {});
  for (const token of tokens) {
    const [, name, end] = /^container_(vue|react)_(open|close)$/.exec(token.type) ?? [];
    if (name) framework = end === "open" ? (name as Framework) : undefined;
    for (const link of token.children ?? []) {
      const href = link.type === "link_open" && link.attrGet("href");
      if (!href || !/^[./]/.test(href)) continue;
      const { pathname, hash } = new URL(href, `http://docs/${relativePath}`);
      const target = pairOf(srcDir, pathname);
      if (!target || target.framework === framework) continue;
      if (framework) {
        throw new Error(
          `${relativePath}: the link to ${href} is for ${NAMES[framework]}, and that page for ` +
            `${NAMES[target.framework]}. Link to ${target.counterpart}.`,
        );
      }
      link.attrs = link.attrs!.filter(([attr]) => attr !== "href");
      link.attrSet(
        ":href",
        `$framework === '${target.framework}' ? '${pathname}${hash}' : '${target.counterpart}'`,
      );
    }
  }
}

/** The framework of a page and its counterpart, when it has one. */
function pairOf(srcDir: string, page: string) {
  const file = `${srcDir}${page.replace(/\.(md|html)$/, "")}.md`;
  const [, framework, counterpart] =
    /^---\n(?:.*\n)*?framework: (vue|react)\ncounterpart: (\S+)\n/.exec(
      existsSync(file) ? readFileSync(file, "utf8") : "",
    ) ?? [];
  return counterpart ? { framework: framework as Framework, counterpart } : undefined;
}

function freeId(id: string, taken: object): string {
  if (!(id in taken)) return id;
  let count = 2;
  while (`${id}-${count}` in taken) count++;
  return `${id}-${count}`;
}

const other = (framework: Framework): Framework => (framework === "vue" ? "react" : "vue");

type Token = ReturnType<MarkdownRenderer["parse"]>[number];

// ── Pages ───────────────────────────────────────────────────

function frameworkOf(path: string, frontmatter: FrameworkFrontmatter): Framework | undefined {
  return (
    frontmatter.framework ?? (VUE_ONLY.some((start) => path.startsWith(start)) ? "vue" : undefined)
  );
}

/** Fills in the framework of a page, and refuses a counterpart that does not exist or point back. */
export function frameworkPage(pageData: PageData, srcDir: string): void {
  const frontmatter = pageData.frontmatter as FrameworkFrontmatter;
  frontmatter.framework = frameworkOf(pageData.relativePath, frontmatter);
  const { framework, counterpart } = frontmatter;
  if (!counterpart) return;
  const file = `${srcDir}${counterpart}.md`;
  const own = `/${pageData.relativePath.replace(/\.md$/, "")}`;
  const its = existsSync(file) ? readFileSync(file, "utf8") : "";
  if (!framework || !its.includes(`\nframework: ${other(framework)}\ncounterpart: ${own}\n`)) {
    throw new Error(
      `${pageData.relativePath}: its counterpart ${counterpart} has to be a page with ` +
        `"framework" of the other one and "counterpart: ${own}".`,
    );
  }
}

/**
 * Decides the framework before anything is painted, and says so on `<html>`: the styles hide the
 * other one. `theme/framework.ts` calls the same function when the reader goes on to another page.
 */
export const frameworkHead: HeadConfig = ["script", { id: "framework" }, chooseSource()];

function chooseSource(): string {
  return `
window.__framework = (page) => {
  const key = "atscript-ui-framework";
  const known = (name) => (name === "vue" || name === "react" ? name : undefined);
  const query = known(new URLSearchParams(location.search).get("framework"));
  const { framework, counterpart, variants = {} } = page;
  if (framework && counterpart && query && query !== framework) {
    location.replace(counterpart + location.search + location.hash);
  }
  const linked = query || known(variants[decodeURIComponent(location.hash.slice(1))]);
  let saved;
  try {
    if (counterpart || (linked && !framework)) localStorage.setItem(key, framework || linked);
    saved = known(localStorage.getItem(key));
  } catch {}
  return (document.documentElement.dataset.framework = framework || linked || saved || "vue");
};`
    .replace(/\n\s*/g, " ")
    .trim();
}

/** The same for the page itself: what the function goes by. */
export function frameworkPageHead({ frontmatter }: PageData): HeadConfig {
  const { framework, counterpart, variants } = frontmatter as FrameworkFrontmatter;
  const page = JSON.stringify({ framework, counterpart, variants }).replaceAll("<", "\\u003c");
  return ["script", {}, `__framework(${page})`];
}

// ── Sidebar ─────────────────────────────────────────────────

type Item = DefaultTheme.SidebarItem & { framework?: Framework };

function itemOf(framework: Framework) {
  return (text: string, to: string | Item[]): Item => ({
    // The name shows only without JavaScript, when both pages are in the list.
    text: `<span class="only-${framework}">${text}<span class="variant-label"> (${NAMES[framework]})</span></span>`,
    ...(typeof to === "string" ? { link: to } : { items: to }),
    docFooterText: text,
    framework,
  });
}

/** Items and groups of the sidebar for one framework; those for both are plain ones. */
export const vue = itemOf("vue");
export const react = itemOf("react");

// ── Search ──────────────────────────────────────────────────

const PARTS =
  /<h([1-6])[^>]*>(.*?)<a[^>]* href="#(.*?)"[^>]*>.*?<\/a><\/h\1>|<div id="([^"]*)" class="variant variant-(vue|react)"><p[^>]*>.*?<\/p>|<!--\/variant-->/gs;

const plain = (html: string) => html.replace(/<[^>]*>/g, "").trim();

interface Section {
  anchor: string;
  titles: string[];
  text: string;
}

/**
 * The entries of a page in the search: one for each section, and one more for each block of one
 * framework, which says so in its title and links to the block.
 */
export function searchSections(file: string, html: string): Section[] {
  const path = file.replace(/^.*\/docs\//, "");
  const [, own] = /^framework: (vue|react)$/m.exec(readFileSync(file, "utf8")) ?? [];
  const page = frameworkOf(path, { framework: own as Framework | undefined });
  const named = (title: string, framework: Framework | undefined) =>
    framework && !title.toLowerCase().includes(framework)
      ? `${title} (${NAMES[framework]})`
      : title;

  const sections: Section[] = [];
  let titles: string[] = [];
  let section: Section | undefined;
  let around: Section | undefined;
  let inside: Framework | undefined;
  let from = 0;
  const open = (anchor: string, path: string[]) => {
    section = { anchor, titles: path.filter(Boolean), text: "" };
    sections.push(section);
  };
  const close = (to: number) => {
    if (section) section.text += ` ${plain(html.slice(from, to))}`;
  };
  for (const match of html.matchAll(PARTS)) {
    const [whole, level, heading, headingId, blockId, framework] = match;
    close(match.index);
    from = match.index + whole.length;
    if (level) {
      const depth = Number(level) - 1;
      const title = named(plain(heading!), depth === 0 ? page : inside);
      titles = [...titles.slice(0, depth), title];
      open(headingId!, titles);
    } else if (framework) {
      inside = framework as Framework;
      around = section;
      open(blockId!, [...titles.slice(0, -1), named(titles.at(-1) ?? "", inside)]);
    } else {
      inside = undefined;
      section = around;
    }
  }
  close(html.length);
  return sections.filter(({ text, titles }) => titles.length > 0 && text.trim());
}

/** Results of the framework the reader has not chosen come later. It runs in the browser. */
export function searchBoost(_id: string, _term: string, stored?: Record<string, unknown>): number {
  const chosen = document.documentElement.dataset.framework;
  const titles = [...((stored?.titles as string[]) ?? []), stored?.title].join(" ").toLowerCase();
  const names = ["vue", "react"].filter((name) => new RegExp(`\\b${name}\\b`).test(titles));
  return names.length === 1 && names[0] !== chosen ? 0.4 : 1;
}

// ── llms.txt ────────────────────────────────────────────────

/** The blocks with plain labels, for a reader who gets the Markdown: both variants, one after the other. */
export function labelledBlocks(markdown: string): string {
  const open: string[] = [];
  let fence: string | undefined;
  return markdown
    .split("\n")
    .flatMap((line) => {
      const [, ticks] = /^\s*(`{3,}|~{3,})/.exec(line) ?? [];
      if (fence) {
        if (ticks?.startsWith(fence) && line.trim() === ticks) fence = undefined;
        return [line];
      }
      if (ticks) {
        fence = ticks;
        return [line.replace(/^(\s*`{3,}\w+) fragment\b/, "$1")];
      }
      const [, colons, name] = /^(:{3,})\s*(\w*)/.exec(line) ?? [];
      if (!colons) return [line];
      if (name) {
        open.push(name);
        return name in NAMES ? [`**${NAMES[name as Framework]}:**`] : [line];
      }
      return (open.pop() ?? "") in NAMES ? [] : [line];
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}
