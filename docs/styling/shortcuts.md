---
description: Change one detail of the look - the title of a form, the mark of a required field, a hover - by adding classes to an as-* style, clearing or replacing it.
---

# Change the Style of a Part

Each part of a form or table has a class with a name, such as `as-form-title`. Behind the name stands a list of utility classes, a [**shortcut**](https://vunor.atscript.dev/guide/shortcuts) of UnoCSS. You add to that list, clear it or replace it, and all places with this part change. This page needs the [setup](/guide/installation#unocss) with [UnoCSS](https://unocss.dev).

Which way for which wish:

| You want to change                     | Way                                        |
| -------------------------------------- | ------------------------------------------ |
| colors, radius, the height of controls | the [theme](/styling/theme)                |
| how one part looks                     | this page                                  |
| the markup, or how it works            | [your own component](/forms/customization) |

You can also write plain CSS for a class: `.as-form-title { font-weight: 400 }`. That is fine for a single detail, but it does not follow the theme or dark mode by itself.

## Override a style {#overriding-a-built-in-as-shortcut}

Put your changes into a map, and merge it with ours. **Yours goes last**, as the later one wins:

```ts
// uno.config.ts
import {
  allShortcuts,
  asPresetVunor,
  defineShortcuts,
  mergeVunorShortcuts,
} from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

const changes = defineShortcuts({
  // A lighter title above each form
  "as-form-title": { "": "!font-400" },
  // Labels in capitals
  "as-field-label": { "": "uppercase tracking-wide" },
  // No mark at required fields
  "as-default-field": { "[&.required_.as-field-label]:after:": "" },
});

export default defineConfig({
  content: { pipeline: { include: [/\.(vue|tsx?|as)($|\?)/] } },
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, changes]))],
});
```

A style is a map of **states**. The key `""` holds the classes that always apply. Other keys are for a state or a part inside, such as `"focus-visible:"` or `"[&_label]:"`. Write only the key that you change; all others stay. How such a map is read, on an example: [Read one of Vunor's](https://vunor.atscript.dev/guide/shortcuts#read-one-of-vunor-s).

The classes themselves, such as `text-current-hl` for the accent color or `$m` for a gap, are in the [list of Vunor](https://vunor.atscript.dev/reference/classes).

## Find the name

Look at the element in the developer tools of your browser: it has the name as its class. To see the classes and keys behind it, print them:

```ts
import { allShortcuts } from "@atscript/ui-styles";

console.log(allShortcuts["as-default-field"]);
```

These are asked for most:

| Name                                                      | What it is                                                                       |
| --------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `as-form-title`, `as-collapsible-title`                   | title of a form, and of a section                                                |
| `as-field-label`, `as-field-description`, `as-error-slot` | label, help text and error of a field                                            |
| `as-default-field`                                        | a field with its input, and the mark of a required one                           |
| `as-description`                                          | all help texts. `as-field-description` and `as-form-description` are built on it |
| `as-close-btn`, `as-overlay`, `as-kbd`                    | close button, loading overlay, a key on a keyboard                               |
| `as-digits`                                               | [all numbers and amounts](#numbers)                                              |
| `as-table`                                                | a table with its header and rows                                                 |

A longer name is often built on a shorter one, so a change of `as-description` reaches all its variants. All names are in the [reference](/api/ui-styles#shortcuts).

## Add, clear or replace {#the-key-mechanic-append-clear-or-replace}

| Your value                                | What happens to our classes under that key |
| ----------------------------------------- | ------------------------------------------ |
| classes                                   | they stay, and yours are added             |
| `""`                                      | they are removed                           |
| `replaceShortcut("…")` from `vunor/theme` | they are removed, and yours take the place |

```ts
import { defineShortcuts } from "@atscript/ui-styles";
import { replaceShortcut } from "vunor/theme";

export const changes = defineShortcuts({
  "as-default-field": {
    // "(required)" in quiet text in place of the red star
    "[&.required_.as-field-label]:after:": replaceShortcut(
      'content-["_(required)"] text-current/60 font-400',
    ),
  },
});
```

::: warning Clearing a key clears all keys inside it
`""` and `replaceShortcut` on a key also remove the states that are nested in it. On the key `""` they remove the **whole** style, with all its states.
:::

More about it, also with three sources: [Change and Merge Shortcuts](https://vunor.atscript.dev/guide/custom-styles#how-it-merges) in the Vunor docs.

## When your class has no effect

Your classes land next to ours on the same element, and UnoCSS decides the order in the stylesheet, not you. So write `!` in front of a class that has to win: `!font-400`.

Font weights show it best. They are written in the order of the number, so a plain `font-400` always loses to a `font-600` that is already there. When the order counts and when it does not: [Who wins](https://vunor.atscript.dev/guide/custom-styles#who-wins).

## Change a hover {#hover-keys}

Our hover styles apply only where a mouse can hover, so that a tapped row on a phone does not stay colored. Use the same key as we do, and your classes join ours:

```ts
import { defineShortcuts } from "@atscript/ui-styles";
import { whenHover } from "vunor/theme";

export const changes = defineShortcuts({
  "as-filter-field": { [whenHover]: "!border-current-hl" },
  // a button that can be disabled
  "as-field-remove-btn": { [`${whenHover}not-disabled:`]: "!bg-current-hl/20" },
});
```

The key of each style is in the printed map, see [above](#find-the-name). A plain `"hover:"` is another key. It loses on a computer unless its classes have a `!`, and on a phone it sticks after a tap. For the buttons of Vunor, such as `c8-filled`, see [Change hover and press](https://vunor.atscript.dev/guide/custom-styles#change-hover-and-press).

## Sizes that you set with CSS {#css-properties}

Two sizes are CSS variables, as the [font of numbers](#numbers) is. Set them on the page, or on any element around the component:

| Variable              | Default | What it changes                                                                                    |
| --------------------- | ------- | -------------------------------------------------------------------------------------------------- |
| `--as-dropdown-max-w` | `64em`  | the greatest width of the dropdown of a filter. It never leaves the screen                         |
| `--as-inset`          | `0px`   | how far the lines between [sections](/forms/collapsible-sections) reach out, to the edge of a card |

```css
.orders-page {
  --as-dropdown-max-w: 42em;
}
```

The height of controls has variables too: [Touch Screens](/styling/touch).

## The font of numbers {#numbers}

Numbers have the font of your page, with all digits equally wide, so that amounts below each other are in line. One variable gives them another font, everywhere: cells and totals of tables, key figures, charts, number fields, counts.

```css
:root {
  --as-digits-font: "IBM Plex Mono", monospace;
}
```

It works with the [pre-built stylesheet](/styling/prebuilt-css#numbers) too. For more than the font, override the style that all numbers are built on:

```ts
import { defineShortcuts } from "@atscript/ui-styles";

export const changes = defineShortcuts({
  "as-digits": "font-mono tracking-tight",
});
```

- **Some numbers are bold**, such as the line with all totals, and stay so. `!font-400` makes all of them light.
- **For numbers in your own markup** take the class `as-digits` as well.
- **A font without digits of one width** does not line up: `9` is wider than `1` there. Most fonts for screens have them.
- **Code keeps its own font**: JSON in a cell, the lines of a CSV file, recovery codes.

## Selectors with a comma {#comma}

A key can hold any selector. Put a list into `:is(…)`:

```ts fragment
"[&_:is(input,textarea)]:": "text-callout",
```

::: danger Without `:is(…)` the rule reaches the whole page
`"[&_input,textarea]:"` is the selector `.your-class input, textarea`: every textarea of your app, also outside of the form.
:::

## Next steps

- [Styles for Your Own Markup](/styling/own-markup)
- [Mark Changed Fields](/forms/changed-marks): the bar at the side of an edited field
- [`@atscript/ui-styles`](/api/ui-styles): all names and functions
