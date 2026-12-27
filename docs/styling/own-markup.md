---
description: Give your own markup the look of the forms and tables around it - Vunor classes, a shortcut of your own, badges, page headers, and a button that fills up.
---

# Styles for Your Own Markup

With the [setup](/guide/installation#unocss) for [UnoCSS](https://unocss.dev) your own markup can use the same colors, sizes and dark mode as our components. The [pre-built stylesheet](/styling/prebuilt-css#what-the-files-hold) has only `as-card` and `as-segment` of the classes on this page: write plain CSS for the others there.

## Classes that follow the theme

These classes come from [Vunor](https://vunor.atscript.dev/guide/what-is-vunor), and work in both modes:

| For             | Class                                                                                                                                                                                               |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| color of a part | `scope-primary`, `scope-error`, `scope-good`: [all that is inside takes its color from it](https://vunor.atscript.dev/guide/colors)                                                                 |
| background      | `layer-0`, `layer-1`, `surface-50`: [layers and surfaces](https://vunor.atscript.dev/guide/layers)                                                                                                  |
| buttons         | `btn` with `c8-filled`, `c8-flat`, `c8-outlined`, `c8-light` or `c8-chrome`: [buttons](https://vunor.atscript.dev/guide/buttons)                                                                    |
| gaps            | `p-$m`, `gap-$s`, `mt-$l`: [spacing](https://vunor.atscript.dev/guide/spacing)                                                                                                                      |
| text and height | `text-body`, `text-callout`: [text styles](https://vunor.atscript.dev/guide/typography#the-styles). `h-fingertip-m`: as high as [an input](https://vunor.atscript.dev/guide/spacing#control-height) |

[All classes](https://vunor.atscript.dev/reference/classes) are in the Vunor docs.

Give a combination that you use often a name of its own, a [shortcut](https://vunor.atscript.dev/guide/shortcuts#write-your-own), next to [your other changes](/styling/shortcuts#overriding-a-built-in-as-shortcut):

```ts
import { defineShortcuts } from "@atscript/ui-styles";

export const changes = defineShortcuts({
  "order-card": "layer-1 border-1 rounded-r2 p-$m flex flex-col gap-$s",
});
```

`border-1` alone is enough: the color of the line [comes from the background](https://vunor.atscript.dev/guide/layers#quiet-text-and-borders). `rounded-r2` follows the [`baseRadius`](https://vunor.atscript.dev/guide/spacing#rounding) of your theme.

## Ready parts for a page

| Class                                                                       | What it is                                                                                                                      |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `as-status-badge`                                                           | a small colored label. For a status with an icon take the component [`<AsStatusBadge>`](/tables/customization#status-own-cells) |
| `as-page-header`, `as-page-toolbar`, `as-page-search` and other `as-page-…` | title, buttons and search box above a table                                                                                     |
| `as-segment` with `as-segment-btn`                                          | a few buttons as one switch, as in the [head of a chart](/tables/charts#tools)                                                  |
| `as-card`                                                                   | the frame of our [charts](/tables/charts#card) and [KPI tiles](/tables/kpis#tile)                                               |
| `as-fpill` and other `as-fpill-…`                                           | a filter drawn as one pill, with its label and its values                                                                       |

::: picture
![Five parts below each other: the title "Orders" with a line below it and the button Import, three colored badges, a switch with Week, Month and Year, a card with a border, and a pill with the label Status and two values.](/pictures/style-parts.webp)

1. **`as-page-header`**
2. **`as-status-badge`**, here with `scope-good`, `scope-warn` and `scope-error`.
3. **`as-segment`**
4. **`as-card`**
5. **`as-fpill`**

:::

```html
<span class="as-status-badge scope-good">paid</span>
```

The full list is in the [reference](/api/ui-styles#shortcuts).

## A button that fills up {#c8-progress}

This button fills from left to right, for an action that starts by itself after a few seconds unless the user clicks first:

::: vue

```html
<button
  type="button"
  class="btn c8-filled scope-primary c8-progress"
  style="--progress-duration: 4000ms"
>
  <span class="c8-progress-fill" />
  <span class="c8-progress-label">Confirm</span>
</button>
```

:::

::: react

```tsx
import type { CSSProperties } from "react";

export function ConfirmButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      className="btn c8-filled scope-primary c8-progress"
      style={{ "--progress-duration": "4000ms" } as CSSProperties}
      onClick={onClick}
    >
      <span className="c8-progress-fill" />
      <span className="c8-progress-label">Confirm</span>
    </button>
  );
}
```

:::

The two spans are both needed: one is the bar, the other keeps the text above it. `--progress-duration` is `4s` by default. The classes only draw the bar; start the action with a timer of your own.

## Next steps

- [Theme & Palette](/styling/theme)
- [Cells of Your Own](/tables/custom-cells)
- [Core Concepts](https://vunor.atscript.dev/guide/core-concepts) of Vunor
