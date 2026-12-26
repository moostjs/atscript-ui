# Icons

About fifty icons, `i-as-search`, `i-as-close` and so on, are baked into the package. With UnoCSS ([set-up](../SKILL.md#unocss)) they work in your own markup too: `<span class="i-as-search" aria-hidden="true"></span>`.

Names: `arrow-{down,up}` `check` `check-circle` `check-square` `chevron-{down,left,right,up}` `chevron-double-{down,left,right,up}` `clock` `close` `collapse-all` `columns` `copy` `ellipsis` `expand-all` `eye` `eye-off` `eye-slash` `field-empty` `field-fill` `filter` `filter-ops` `grip` `grouping` `info` `loading` `menu` `moon` `pin` `pin-filled` `plus` `refresh` `rows` `search` `settings` `sort` `sort-asc` `sorters` `star` `star-filled` `status-{error,good,info,neutral,warning}` `sun` `trash` `value-help` `warning`. `eye` and `eye-off` are drawn as people (a view that others can see).

## One icon: `iconOverrides`

```ts fragment
asPresetVunor({
  iconOverrides: {
    // a name of ours: replaced everywhere. A new name: the class i-as-truck
    truck:
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M2 6h12v10H2zM15 9h4l3 4v3h-7z"/></svg>',
  },
});
```

- The value is an SVG as text. A name of Iconify such as `ph:truck` does not work here.
- `currentColor`, a `viewBox`, no `width` and `height`: then the icon has the color and size of the text. Larger: `text-[1.25em]` on it.
- A misspelled name gives no message: it adds an icon, and ours stays.

## A collection, or a prefix of your own

There can be only one `presetIcons()`. Switch ours off and register our icons on yours:

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor, bakedIcons } from "@atscript/ui-styles";
import { defineConfig, presetIcons } from "unocss";
import { vunorShortcuts } from "vunor/theme";

const mine: Record<string, string> = {}; // in place of iconOverrides, which `icons: false` switches off too

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: [
    ...asPresetVunor({ icons: false }),
    presetIcons({
      collections: {
        as: (name) => ({ ...bakedIcons, ...mine })[name],
        // npm i -D @iconify-json/lucide
        lucide: () => import("@iconify-json/lucide/icons.json").then((file) => file.default),
      },
    }),
  ],
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

Now `i-lucide-truck` works next to `i-as-search`. SVG files of a folder, or icons loaded from Iconify by alias: `shop: createIconsLoader({ iconsDir: "icons", aliases: { truck: "ph:truck" } })` of `@atscript/ui-styles` as another collection. It needs Node.js: config files only. It keeps loaded icons in the folder, and gives files the color of the text unless they begin with `<!-- colored -->`.

## Icons named in an `.as` file

`@ui.form.prefix.icon 'i-as-truck'`: UnoCSS makes an icon only when it finds its name in a file that it reads, so `include` needs `as`. A type that comes from a server is not among your files: `safelist: ["i-as-truck"]` in the config.
