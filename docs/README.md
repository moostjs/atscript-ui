# The docs site

The site is `ui.atscript.dev`, built with VitePress: `pnpm docs:dev`, `pnpm docs:build`. This page is
for its authors and is not on the site.

## Vue and React

A reader chooses Vue or React once, and every page follows. So write a page for both wherever only the
code differs:

```md
Text for everybody.

::: vue

`src/my-form.vue`

:::

::: react

`src/my-form.tsx`

:::
```

- Leave a blank line after the opening line and before the closing one. On GitHub the text between them
  then reads as usual.
- A block takes any Markdown, headings too. The page outline shows the headings of the chosen framework.
- With another container inside (`::: info`), the outer one gets one more colon: `:::: react`.
- The order is Vue first, then React. A block may stand alone when the other framework has nothing to say.
- A block has the link `#<id of its heading>-vue` or `-react` (`-react-2` for the second one below the
  same heading). A link to it switches the framework, as `?framework=react` does.
- A `vue` or `tsx` example outside of a block stops the build: it belongs to one framework.
- Keep facts out of the blocks when they are the same for both, and call a prop or a callback by a name
  that both have (`formData`, "the submit callback").

Without JavaScript, and in `llms.txt`, both blocks show, each with the name of its framework.

### A page of one framework

Where the two have little in common (installation, custom components, the API reference) there are two
pages. These two lines go together at the start of the frontmatter, and the other page points back:

```yaml
---
framework: react
counterpart: /guide/installation
---
```

- Name the framework in the title of the page: it is what the search and other sites show.
- `counterpart` is where the switch leads to. Leave it out when there is no such page.
- In the sidebar (`.vitepress/config.ts`) the entry goes through `vue(…)` or `react(…)`.

## Examples

`pnpm docs:examples` checks the examples of all pages and of the skills against the packages as they are
built (run `pnpm build` first). It names the page and the line of an error. `pnpm docs:examples forms/arrays`
checks one page.

- Every `atscript` example is compiled, those of the skills too. Fields without a type around them are fine.
- Every annotation named in the text (`@ui.form.order`) has to exist.
- The `vue` examples with a `<script setup>` and, for React, every `tsx` and `ts` example are type-checked. Of
  the skills only the files `react*.md`.

So write an example that a reader can copy as a whole:

- Imports of `./x.as` find the type of that name in an `atscript` example of the page, or of another page.
- Imports of other files find the example that exports the name, or for a component of Vue the one that
  starts with `<!-- its-name.vue -->`. If the page does not show it, it is `any`, and the check lists it.
- What is only a piece of code gets the word `fragment` after its language: ` ```tsx fragment `. Use it
  where the whole example would hide the point.
- A signature in the API reference is `typescript`, not `ts`.
