# Installation

This page wires `@atscript/ui-styles` into a fresh Vite app: the UnoCSS preset and the CSS hookup.

## Install dependencies

::: vue

```bash
pnpm add @atscript/ui-styles vunor unocss @unocss/reset unplugin-vue-components
```

You also need the `@atscript/vue-*` packages whose components you actually use:

```bash
pnpm add @atscript/vue-form @atscript/vue-table @atscript/vue-wf
pnpm add @atscript/db-client @uniqu/core   # peers your app shares with them
```

:::

::: react

```bash
pnpm add @atscript/ui-styles
pnpm add -D vunor unocss @unocss/reset
```

The packages with the components are in [Installation](/guide/installation-react).

:::

`vunor` is a peer dependency of `@atscript/ui-styles`. Installing it explicitly keeps your lockfile aligned with the version atscript-ui was tested against.

::: vue

vunor lists `unocss` as its own peer instead of bundling it, so your app's copy is the one it uses. vunor 0.5 also lists `vue` and `reka-ui` as peers; vunor 0.6 needs neither.

:::

::: react

Take vunor 0.6 or later: it needs nothing but `unocss`. (0.5 asks for Vue component packages as peers.)

:::

## `vite.config.ts`

::: vue

Register UnoCSS and `unplugin-vue-components` with `AsResolver()` from `@atscript/ui-styles/vite`.

```typescript
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import UnoCSS from "unocss/vite";
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

export default defineConfig({
  plugins: [
    vue(),
    UnoCSS(),
    Components({
      resolvers: [AsResolver()],
    }),
  ],
});
```

`AsResolver()` auto-imports Tier-1 components — the ones you tag directly in templates: `<AsForm>`, `<AsField>`, `<AsIterator>`, `<AsTable>`, `<AsTableRoot>`, `<AsWindowTable>`, `<AsFilters>`, `<AsPresetPicker>`, `<AsTableActions>`, `<AsWfForm>`. Tier-2 default implementations (`AsInput`, `AsSelect`, `AsFilterDialog`, …) are public and importable but **not** auto-resolved — you import them explicitly when you compose custom `:types` / `:components` maps. Composables (`useTable`, `useFormState`, …) always require an explicit `import`.

:::

::: react

```ts
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), UnoCSS(), react()],
});
```

:::

## `uno.config.ts`

Add `asPresetVunor()` to the preset list. Merge `allShortcuts` (the full atscript-ui shortcut tree) through `vunorShortcuts()` so vunor can expand its primitives inside our shortcut bodies.

```typescript
import { defineConfig } from "unocss";
import {
  allShortcuts,
  asPresetVunor,
  defineShortcuts,
  mergeVunorShortcuts,
} from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: {
    filesystem: ["src/**/*.{vue,ts,tsx}"],
  },
  presets: asPresetVunor({
    baseRadius: "6px",
    // Brand colors, fingertip ladder, typography, animation, etc. all sit
    // flat at this level — `asPresetVunor` accepts the full presetVunor()
    // theme. See [Theme & Palette](/styling/theme) for the full option list.
    // palette: { colors: { primary: '#a855f7' } },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

A few notes:

- **`asPresetVunor()` already returns `Preset[]`** — pass it directly. Don't wrap it in another array, or UnoCSS will flatten silently and lose the extractor.
- **`vunorShortcuts(allShortcuts)`** — the wrapper that compiles vunor shortcut objects into UnoCSS-compatible `[selector, body]` tuples. Required when you pass our shortcuts to UnoCSS's `shortcuts` option.
- **`content.filesystem`** scans your own source files. You don't need to add `node_modules/@atscript/**` — the preset registers a custom extractor that walks the imports of our packages, `<AsX>` tags and helper calls such as `createDefaultTypes()` in your code and pulls in pre-computed safelists.

### Adding your own shortcuts

`mergeVunorShortcuts` is associative — feel free to layer in app-specific shortcuts on top of the library's:

```typescript
const appShortcuts = defineShortcuts({
  "page-shell": "flex flex-col min-h-screen layer-0",
  "page-header": "flex items-center gap-$m px-$l py-$s border-b-1",
});

export default defineConfig({
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(mergeVunorShortcuts([allShortcuts, appShortcuts]))],
});
```

### SSR

For SSR setups, UnoCSS still works the same way, but make sure `unocss/vite` runs in both client and server passes so the safelist matches. You may also want to add an extra `presetIcons()` for icons referenced from `.as` schemas (annotation values that emit `i-as-*` class names statically). You only need that escape hatch when `@ui.form.prefix.icon` or similar paints a class name our extractor can't see in your sources:

```typescript
safelist: ["i-as-star-filled", "i-as-search"];
```

## CSS hookup

Import a CSS reset and UnoCSS's virtual stylesheet exactly once, at your app entry:

::: vue

```typescript
// src/main.ts
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

:::

::: react

```tsx
// src/main.tsx
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import { createRoot } from "react-dom/client";
import { App } from "./app";

createRoot(document.getElementById("root")!).render(<App />);
```

:::

That's all the CSS plumbing needed for the UnoCSS path. UnoCSS generates utility CSS on-demand, scoped to the safelist (your source + atscript-ui's component classes).

Typography is intentionally **not** baked into `@atscript/ui-styles` — real consumers bring their own font stack.

## Verify

Mount any primary component and inspect the network panel.

::: vue

```vue
<script setup lang="ts">
import { createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Contact);
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" />
</template>
```

:::

::: react

```tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes();

export function App() {
  const { def, formData } = useAsFormDef(Contact);
  return <AsForm def={def} formData={formData} types={types} />;
}
```

:::

In your browser's network panel, look for the UnoCSS-generated stylesheet (`/@unocss-devtools/...` in dev, hashed `.css` in build). You should see `as-form`, `as-field-label`, `as-default-field`, and the underlying `scope-*` / `layer-*` rules. If you don't see them, the extractor isn't reaching your source — double-check `content.filesystem` covers your files and that `<AsForm>` is actually being rendered.

## Next steps

- [Theme & Palette](/styling/theme) — set your brand color and radius.
- [Icons](/styling/icons) — swap baked icons or add brand glyphs.
- [The as-\* Shortcut System](/styling/shortcuts) — how the shortcut tree is organized and how to extend it.
