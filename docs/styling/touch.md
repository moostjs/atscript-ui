---
description: One CSS rule that makes the buttons, inputs and other controls of forms and tables large enough for a finger, and leaves them small for a mouse.
---

# Touch Screens

Buttons, inputs and menu items are made for a mouse. One rule in your CSS makes them 44 pixels high on a touch screen, and leaves other screens as they are. It works with [UnoCSS](https://unocss.dev) and with the [pre-built stylesheet](/styling/prebuilt-css):

```css
@media (pointer: coarse) {
  html:root {
    --v-fingertip: 44px;
    --v-fingertip-half: 22px;
    --v-fingertip-xs: 44px;
    --v-fingertip-s: 44px;
    --v-fingertip-m: 44px;
  }
}
```

::: warning Write `html:root`, not `:root`
The stylesheet sets the same variables on `:root`. If it loads after your rule, a plain `:root` has no effect.
:::

::: picture
![The form of an order twice. In the second one the inputs, the select and the button are higher.](/pictures/style-touch.webp)

1. **For a mouse.**
2. **For a finger**, with this rule. The text keeps its size.

:::

A "fingertip" is the [height of a control](https://vunor.atscript.dev/guide/spacing#control-height) in Vunor, in five sizes. Set all five variables: each belongs to other controls, down to `-xs` for the small icon buttons and the rows of a table.

## Tables that scroll {#row-height}

::: warning Set the height of the rows too
`<AsWindowTable>` has a fixed row height, 32 pixels by default, and a virtual `<AsTable>` the one that you give it. It wins over the rule above, and cuts off the area that takes the tap.
:::

Give them 44 or more on a touch screen:

::: vue

```vue
<script setup lang="ts">
import { AsTableRoot, AsWindowTable } from "@atscript/vue-table";

const touch = matchMedia("(pointer: coarse)").matches;
</script>

<template>
  <AsTableRoot url="/api/orders">
    <AsWindowTable :row-height="touch ? 44 : 32" />
  </AsTableRoot>
</template>
```

For a virtual `<AsTable>` the prop is `virtual-row-height`.

:::

::: react

```tsx
import { AsTableRoot, AsWindowTable } from "@atscript/react-table";

const touch = matchMedia("(pointer: coarse)").matches;

export function Orders() {
  return (
    <AsTableRoot url="/api/orders">
      <AsWindowTable rowHeight={touch ? 44 : 32} />
    </AsTableRoot>
  );
}
```

For a virtual `<AsTable>` the prop is `virtualRowHeight`.

:::

A server has no `matchMedia`. If it renders the page, ask after the page has loaded.

## What grows, and what does not

| Controls                                                                                                | On a touch screen                                                                                                            |
| ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| inputs, selects, buttons, menu items, options of a list, chips                                          | become as high as the rule says                                                                                              |
| the Clear button of a list, the switch between the variants of a union                                  | become higher, and the row of their label with them                                                                          |
| checkboxes and headers in a table, the × that empties or removes a field                                | look the same. An invisible area around them takes the tap                                                                   |
| the grip and the move buttons of a row in the [settings of a table](/tables/config-dialog#the-settings) | become as large as the rule says. A row always shows "Move up" and "Move down". With a mouse it shows four buttons, on hover |
| the lists of [groups and totals](/tables/totals#totals-list), with their grips and arrows               | are large enough for a finger there, also without the rule                                                                   |
| the edge of a column head, which changes the width                                                      | looks the same. The padding of the head takes the finger                                                                     |
| the scrollbar of [`<AsWindowTable>`](/tables/window-table)                                              | looks the same. An invisible area around its thumb takes the finger                                                          |
| the × of a chip, the decimals of a price, links such as "Clear all"                                     | get a large enough area on touch screens only                                                                                |

## Other sizes for everybody

The option `fingertip` of the [theme](/styling/theme#options) changes the sizes on every screen, for a mouse too.

## Next steps

- [Theme & Palette](/styling/theme)
- [Scroll Thousands of Rows](/tables/window-table)
- [Spacing](https://vunor.atscript.dev/guide/spacing#touch-screens) in the Vunor docs, for your own controls
