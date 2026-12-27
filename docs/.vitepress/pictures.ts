// The pictures of the pages. In the Markdown they are plain images, `![alt](/pictures/name.webp)`; the site
// takes the one for the mode and the width of the reader. How to make one: `docs/README.md`.
import { readFileSync } from "node:fs";
import { basename } from "node:path";
import { fileURLToPath } from "node:url";
import container from "markdown-it-container";
import type { MarkdownRenderer } from "vitepress";

type Size = [width: number, height: number];

const file = fileURLToPath(new URL("../pictures/sizes.json", import.meta.url));

/**
 * `::: picture`: an image, a caption, and a numbered list that says what the marks are. Each image is there
 * for light and for dark; the browser does not load the hidden one.
 */
export function pictureBlocks(md: MarkdownRenderer): void {
  md.use(container, "picture", {
    render: (tokens: { nesting: number }[], index: number) =>
      tokens[index]!.nesting > 0 ? '<figure class="picture">\n' : "</figcaption></figure>\n",
  });
  // The first paragraph is the image, the rest the caption.
  md.core.ruler.push("picture_caption", (state) => {
    state.tokens.forEach((token, index) => {
      if (token.type !== "container_picture_open") return;
      const [open, inline, close] = state.tokens.slice(index + 1, index + 4);
      const [image, ...others] = inline?.children ?? [];
      if (image?.type !== "image" || others.length > 0 || !image.content)
        throw new Error(
          `${state.env.relativePath}: "::: picture" starts with a line of its own for the image, ` +
            "`![what it shows](/pictures/name.webp)`.",
        );
      open!.hidden = true;
      close!.hidden = true;
      inline!.children!.push(
        Object.assign(new state.Token("html_inline", "", 0), { content: "\n<figcaption>\n" }),
      );
    });
  });
  const plain = md.renderer.rules.image!;
  md.renderer.rules.image = (tokens, index, options, env, self) => {
    const token = tokens[index]!;
    const src = token.attrGet("src") ?? "";
    if (!src.startsWith("/pictures/")) return plain(tokens, index, options, env, self);
    const name = basename(src, ".webp");
    const size = (JSON.parse(readFileSync(file, "utf8")) as Record<string, Record<string, Size>>)[
      name
    ];
    if (!size) throw new Error(`${env.relativePath}: no picture ${src}, see docs/README.md`);
    const alt = md.utils.escapeHtml(token.content);
    const sized = ([width, height]: Size) => `width="${width}" height="${height}"`;
    return ["", "-dark"]
      .map(
        (mode) =>
          `<picture class="picture${mode || "-light"}">` +
          `<source media="(max-width: 640px)" srcset="/pictures/${name}-phone${mode}.webp" ${sized(size.phone!)}>` +
          `<img src="/pictures/${name}${mode}.webp" alt="${alt}" ${sized(size.wide!)} loading="lazy" decoding="async">` +
          "</picture>",
      )
      .join("");
  };
}
