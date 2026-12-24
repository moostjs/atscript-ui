// The code of the home page: words after the language of a fence change what the page shows of it.
//
// `excerpt`: only the lines between the comments `#region` and `#endregion`, without the indent they
// have in common and with a blank line from one region to the next. `pnpm docs:examples` checks it all.
// `parts`: each run of lines between blank ones becomes one element, so that the page can light it up
// or lay it out. With `choose` too, it is a radio button named by the property it declares.
import type { MarkdownOptions } from "vitepress";

type Transformer = NonNullable<MarkdownOptions["codeTransformers"]>[number];
type Code = Parameters<NonNullable<Transformer["code"]>>[0];
type Child = Code["children"][number];
type Element = Extract<Child, { type: "element" }>;

const textOf = (node: Child): string =>
  node.type === "text" ? node.value : "children" in node ? node.children.map(textOf).join("") : "";
const isBlank = (line: Element) => textOf(line).trim() === "";
const indentOf = (line: Element) => /^ */.exec(textOf(line))![0].length;
/** The lines with what stands between them in a `code` element. */
const spaced = (lines: Element[]) =>
  lines.flatMap((line): Child[] => [line, { type: "text", value: "\n" }]);

function excerptOf(lines: Element[]): Element[] {
  const regions: Element[][] = [];
  let inside = false;
  for (const line of lines) {
    const [, end] = /#(end)?region\b/.exec(textOf(line)) ?? [];
    if (/#(end)?region\b/.test(textOf(line))) {
      inside = !end;
      if (inside) regions.push([]);
    } else if (inside) regions.at(-1)!.push(line);
  }
  if (!regions.length) throw new Error("An `excerpt` of the home page has no `#region`.");
  const shown: Element[] = [];
  for (const region of regions) {
    const indent = Math.min(...region.filter((line) => !isBlank(line)).map(indentOf));
    for (const line of region) cut(line, indent);
    if (shown.length)
      shown.push({ type: "element", tagName: "span", properties: {}, children: [] });
    shown.push(...region);
  }
  return shown;
}

/** Takes the first characters off a line, wherever its tokens begin. */
function cut(node: Element, count: number): number {
  for (const child of node.children) {
    if (!count) break;
    if (child.type === "text") {
      const length = Math.min(count, child.value.length);
      child.value = child.value.slice(length);
      count -= length;
    } else if (child.type === "element") count = cut(child, count);
  }
  return count;
}

function partOf(lines: Element[], choose: boolean): Element {
  const name = /(?:interface (\w+)|(\w+)\??:[^:]*$)/.exec(textOf(lines.at(-1)!));
  const value = name?.[1] ?? name?.[2];
  const children = spaced(lines);
  if (!choose || !value) {
    return { type: "element", tagName: "span", properties: { class: "part" }, children };
  }
  const input: Element = {
    type: "element",
    tagName: "input",
    properties: {
      type: "radio",
      name: "model",
      value,
      checked: value === "total",
      // A reload or the way back starts with this choice again.
      autocomplete: "off",
      "aria-label": value,
      "aria-describedby": `model-${value}`,
    },
    children: [],
  };
  return {
    type: "element",
    tagName: "label",
    properties: { class: "part" },
    children: [input, ...children],
  };
}

export const codeParts: Transformer = {
  name: "home:parts",
  code(node) {
    const words = (this.options.meta?.__raw ?? "").split(/\s+/);
    const isExcerpt = words.includes("excerpt");
    const hasParts = words.includes("parts");
    if (!isExcerpt && !hasParts) return;
    let lines = node.children.filter((child): child is Element => child.type === "element");
    if (isExcerpt) lines = excerptOf(lines);
    if (!hasParts) {
      node.children = spaced(lines);
      return;
    }
    const parts: Element[][] = [[]];
    for (const line of lines) {
      for (const token of line.children) {
        if (token.type === "element" && /^\s*@/.test(textOf(token)))
          token.properties.class = "anno";
      }
      const blank = isBlank(line);
      if (blank || /^}$/.test(textOf(line))) parts.push([]);
      if (!blank) parts.at(-1)!.push(line);
    }
    node.children = parts
      .filter((part) => part.length > 0)
      .map((part) => partOf(part, words.includes("choose")));
  },
};
