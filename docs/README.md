# The docs site

The site is `ui.atscript.dev`, built with VitePress: `pnpm docs:dev`, `pnpm docs:build`. This page is
for its authors and is not on the site.

`pnpm docs:check` runs all checks and the build, after `pnpm build`. It stops at the first that fails; each
one has its own command below.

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

## The home page

`index.md` renders `.vitepress/theme/home/HomePage.vue`, one component for each section. It is there to
catch the eye, and the pages behind its links explain. So keep to these limits:

- A heading has at most five words, the line below it at most fifteen, and a label in a drawing at most five.
- A section has one link into the docs, or one for each framework. The rest of it is something to look at.

How it is made:

- Its examples are in `home/snippets/`, one file each, and `pnpm docs:examples home/snippets` checks them.
  Those of one framework have `framework:` in their frontmatter.
- ` ```vue excerpt ` shows only the lines between the comments `#region` and `#endregion`, about twelve. The
  whole example is still checked.
- ` ```atscript parts ` splits an example at its blank lines, so that each part can stand next to the field it
  makes. With `choose` too, a part can be selected and lights up what it makes (`.vitepress/code-parts.ts`).
- The forms and tables on it are drawings (`home/mock.css`), hidden from screen readers. Compare them with the
  components when the default theme changes.
- The dashboard (`AnalyticsSection.vue`) is a drawing that works, so screen readers get it too. All its numbers
  are added up from the sales in `home/sales.ts`.

## Pictures

A page gets a picture when it answers a question faster than the text: where is it, what does it look like,
what happens next. Pages about code need none. One script makes them all, so that they look alike and can be
made again when the look changes:

```bash
pnpm docs:pictures                   # all, after `pnpm build`. Some minutes
pnpm docs:pictures totals-bar        # one
pnpm docs:pictures --sheet all.png   # and all of them side by side, on all-1.png, all-2.png …
pnpm docs:pictures --check           # writes nothing, and says which picture is out of date
```

The check is not a part of `pnpm docs:check`. Run it after a change of the look.

In a page a picture is an image with a caption, and a numbered list that says what its marks are. The list is
real text: the search, screen readers and `llms.txt` have it, and it has to make sense without the picture.

```md
::: picture
![What the picture shows, for somebody who does not see it.](/pictures/totals-bar.webp)

The bar, here with two levels.

1. **A level** is a chip. Its menu changes the period.
2. **Add a level.**

:::
```

The site takes the picture for light or dark, and on a phone the narrow one, by itself.

### Add one

`docs/pictures/` is a small shop with its own server and made-up data. The files in `lists/` say what is on each
picture: the page, what the user has done, the part to show, and the marks. All words for that are explained in
`pictures.mjs`.

- **The type of the page.** A form is made of the type that stands on the page: `type: "forms/arrays#Order"` is the
  `Order` of `forms/arrays.md`, and a change of the example changes the picture. `write-types.mjs` copies it to
  `from-docs/`, which is not in git.
- **One shop** for all else. Take its types (`shop/`), its rows (`server/data.ts`) and its pages (`pages/`, all in
  `ShopPage.vue`), so that the same names and numbers come back on every page. No real people or companies.
- **The default look.** `shell.css` styles the page around the components, never a component. What looks bad in
  one is to be corrected in its package.
- **At most five marks**, in the order of the list. A number stands beside the element, never on it: in the margin,
  in one line with the others, and a thin line leads to what it means. Take an arrow for "press here", a bracket for
  several things, a frame for an area. If an element is missing, or a number or a line would cross a text or an icon,
  the picture is not made, and the script says why.
- **Two versions, light and dark, each wide and for a phone.** They have the size in which they are shown, up to 688
  and 342 px, so that their text stays readable. If a phone has other buttons than the list names, `desktop: true`
  keeps those of the wide one.
- **Look at each picture** at its full size before you commit it, and at the sheet. Aim below 80 KB for a file.
- Only what is released.

To look at a page of the shop, start `node docs/pictures/serve.mjs` and open the address that it prints.

### A diagram

For who does what in which order, write a block of the language `sequence` in place of the image. The site draws it
as SVG with real text (`.vitepress/sequence.ts`), and `llms.txt` has the block as it is:

````md
::: picture

```sequence
User | Form | Server
Form: 1. copies its data
Form -> Server: the changes
~ hours or days
```

1. **The copy** is what this request sends.

:::
````

The first line names the lanes. Below it stand notes in a lane, arrows between two, and pauses.

A second run gives the same files: the day, the language and the data are fixed, and date inputs are written as in the
United States. Only the numbers in tables have the font of the system, so make the pictures on a Mac.

## Examples

`pnpm docs:examples` checks the examples of all pages and of the skills against the packages as they are
built (run `pnpm build` first). It names the page and the line of an error. `pnpm docs:examples forms/arrays`
checks one page.

- Every `atscript` example is compiled, those of the skills too. Fields without a type around them are fine.
- Every annotation named in the text (`@ui.form.order`) has to exist.
- The `vue` examples with a `<script setup>` and, for React, every `tsx` and `ts` example are type-checked. Of
  the skills every `vue`, `tsx` and `ts` example, those of the server too. The files of one skill count as one page.

So write an example that a reader can copy as a whole:

- Imports of `./x.as` find the type of that name in an `atscript` example of the page, or of another page.
- Imports of other files find the example that exports the name, or for a component of Vue the one that
  starts with `<!-- its-name.vue -->`. If the page does not show it, it is `any`, and the check lists it.
- What is only a piece of code gets the word `fragment` after its language: ` ```tsx fragment `. Use it
  where the whole example would hide the point.
- A signature in the API reference is `typescript`, not `ts`.

## The API reference

`pnpm docs:api` compares `docs/api/*.md` with the types of the built packages, in a few seconds.
`pnpm docs:api vue-form` shows the problems of one page. It goes by these rules:

- **Package.** A page is about the package in its title (`# @atscript/ui`). With another title it says so in
  the frontmatter: `package: "@atscript/ui"`. Several pages can share a package.
- **Exports.** Each export is named on one of the pages of its package. A mention is enough, such as a line
  "For adapters". `Use…Options` or `as*Shortcuts`, in backticks, stands for all names like it. Exports marked
  `@internal`, at their declaration or at the `export { … }` of `src/index.ts`, are not asked for.
- **Signatures** are ` ```typescript ` blocks: interfaces, types, functions, constants. All members are there,
  or the comment `// …` says that it is a part. Code that runs is skipped, and so is a block with the word
  `fragment`.
- **Components.** Below a heading with its name, the section names all props, events and slots of a component,
  in a table or in the text, or the type that has them (`UseTableOptions`). `// …` in a block of the section
  turns this off.
- **Tables** are checked by the head of their first column: Prop, Event, Slot, Option, Function, Method, Member,
  Field, State, Export, Hook, Composable, Component, Type. The nearest heading above with the name of an
  export says whose they are.
- **Defaults** are written "Default `25`". They are compared with the props of the Vue components, and with the
  comments in the types where these say it in the same way.

Two lists are made by scripts, between `<!-- generated -->` and `<!-- /generated -->`, and the check says when they
are out of date. Text outside of these lines is yours to edit:

- **All exports** on `api/index.md`: `pnpm docs:api --write`. Each links to the heading with the name of the export, else
  to the heading above the signature or the text that names it. Headings need an `{#id}` for that. What stands below
  "For adapters" is left out. So run it after an API page has changed.
- **`api/ui-text-codes.md`**: `node docs/scripts/gen-text-codes.mjs`, from the built `@atscript/ui`.

It does not read the prose, and it runs no example.

## Links

`pnpm docs:links` checks the built site (`pnpm docs:build` first): every link and `#heading` of the pages, and
each `https://ui.atscript.dev/…` in this repo, the skills and the READMEs too. For other repos name their
folders: `pnpm docs:links ../aoothjs ../moostjs`.

### A heading or a page that moves

Old links stay in use, so say where they lead:

- **A heading** goes to another page, or gets another id: `.vitepress/moved-headings.ts`, the old page with the
  id → the new address. The site follows it in the browser. Links with `-vue` or `-react` at the end need no
  entry of their own. A heading that is still on the page wins, so take it off the old one.
- **A page** goes: `public/_redirects`, one line for Netlify. The `#…` stays in the address, so an entry for a
  heading of that page has the **new** page on its left side.

`pnpm docs:links` also checks both files. To try a moved heading, open the old address in `pnpm docs:dev`, or in
the built site (`pnpm --filter docs run serve`). Neither of them knows `_redirects`: only a deploy does, so try
such an address on a preview deploy.
