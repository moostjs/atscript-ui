---
description: Replace a built-in icon, add your own, use a whole icon collection next to ours, and icons named in an .as file.
---

# Icons

Our components use about fifty icons, by names such as `i-as-search` and `i-as-close`. They are part of the package, so nothing is loaded while you build. With the [setup](/guide/installation#unocss) for [UnoCSS](https://unocss.dev) you can replace them, add others, and use them as classes in your own markup:

```html
<span class="i-as-search" aria-hidden="true"></span>
```

## Replace or add an icon

`iconOverrides` takes the name without `i-as-`, and an SVG as text:

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor({
    iconOverrides: {
      // replaces ours everywhere
      search:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="M15 15l6 6"/></svg>',
      // a new name: the class i-as-truck
      truck:
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M2 6h12v10H2zM15 9h4l3 4v3h-7z"/></svg>',
    },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

- **Use `currentColor`**, so that the icon has the color of the text around it, in dark mode too.
- **Give it a `viewBox` and no fixed width or height.** It is then as large as the text: `1em`.
- The value is an SVG. A name from an icon collection, such as `ph:truck`, does not work here.

The names of all built-in icons: `Object.keys(bakedIcons)`, with `bakedIcons` from `@atscript/ui-styles`.

## A whole icon collection {#own-preset}

To use a collection of [Iconify](https://icon-sets.iconify.design), such as Lucide, you need the [icon preset](https://unocss.dev/presets/icons) of UnoCSS, and only one of them can be in a config. So switch ours off, and give yours our icons too:

```bash
npm install -D @iconify-json/lucide
```

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor, bakedIcons } from "@atscript/ui-styles";
import { defineConfig, presetIcons } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: [
    ...asPresetVunor({ icons: false }),
    presetIcons({
      collections: {
        as: (name) => bakedIcons[name],
        lucide: () => import("@iconify-json/lucide/icons.json").then((file) => file.default),
        shop: {
          logo: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor"><path d="M3 9l9-6 9 6v12H3z"/></svg>',
        },
      },
    }),
  ],
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

Now `i-lucide-truck` and `i-shop-logo` work next to `i-as-search`.

::: warning `iconOverrides` has no effect with `icons: false`
Merge your changes yourself: `as: (name) => ({ ...bakedIcons, ...mine })[name]`.
:::

## Icons in an `.as` file {#icons-in-types}

A field can have an icon in its input:

```atscript
@meta.label 'Ship to'
@ui.form.prefix.icon 'i-as-truck'
city: string
```

UnoCSS generates an icon only when it finds the name in a file that it reads. The `include` above has `as` in it for this reason. A type that comes from a server is not in your files, so list its icons in the [`safelist`](https://unocss.dev/guide/extracting#safelist) of the config: `safelist: ["i-as-truck"]`.

## Size

Our icons grow with the text around them, as their size is in `em`. Do the same in your own markup: `text-[1.25em]` on the icon makes it a little larger than the text.

## Next steps

- [Change the Style of a Part](/styling/shortcuts)
- [Icons](https://vunor.atscript.dev/guide/icons#icons-from-your-own-files) in the Vunor docs: a folder of SVG files as a collection
- [`@atscript/ui-styles`](/api/ui-styles): `createIconsLoader`, which reads icons from a folder while you build
