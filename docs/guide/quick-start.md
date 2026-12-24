---
outline: deep
---

# Quick Start

Build a working form from an `.as` schema in about ten minutes.

::: vue

By the end you'll have:

- A Vue 3 + Vite app with `unplugin-atscript`, UnoCSS, and `AsResolver` wired up.
- A `Contact.as` schema rendering as `<AsForm>` with labels, validation, and a submit button.
- A `Product.as` schema rendering as `<AsTable>` against a `moost-db` REST endpoint with filtering and sort.

:::

::: react

By the end you'll have:

- A React 19 + Vite app with `unplugin-atscript` and UnoCSS wired up.
- A `Contact.as` schema rendering as `<AsForm>` with labels, validation, and a submit button.
- A `Product.as` schema rendering as `<AsTable>` against a `moost-db` REST endpoint with filtering and sort.

With Next.js the setup is another one: [Next.js](./nextjs).

:::

::: info Prerequisites
This guide assumes you already have a Vite project with Vue 3 or React 19 and you're comfortable installing the atscript toolchain. If `asc` and `.as.d.ts` are new concepts, run through the [atscript Quick Start](https://atscript.dev/packages/typescript/quick-start) first — it takes five minutes and explains the compilation model that drives every page below.
:::

## 1. Install

::: vue

```bash
pnpm add @atscript/ui @atscript/ui-fns @atscript/ui-styles @atscript/vue-form @atscript/vue-table @atscript/db-client @uniqu/core vunor
pnpm add -D @atscript/typescript @atscript/db unplugin-atscript unplugin-vue-components unocss @unocss/reset
```

What each package does:

- **`@atscript/ui`** — framework-agnostic core (FieldResolver, FormDef, TableDef, validators).
- **`@atscript/ui-styles`** — UnoCSS preset, `AsResolver`, baked icon set.
- **`@atscript/vue-form` / `@atscript/vue-table`** — Vue 3 components.
- **`vunor`** — the internal shortcuts/styling engine atscript-ui composes its `as-*` classes on top of.
- **`@atscript/typescript`** + **`unplugin-atscript`** — compile `.as` files to `.as.d.ts` and `.as.js` (the bundler does this in-memory at dev time).
- **`@atscript/ui-fns`** — opt-in dynamic resolver (we'll use it for `@ui.form.fn.*` and `@ui.form.validate`).
- **`@atscript/db`** — here only its compiler plugin, for the `@db.*` annotations of the table's schema.
- **`@unocss/reset`** — the CSS reset the styles build on.
- **`unplugin-vue-components`** — auto-imports `<AsForm>` / `<AsTable>` etc. via `AsResolver()`.

:::

::: react

```bash
pnpm add @atscript/ui @atscript/ui-fns @atscript/ui-styles @atscript/react-form @atscript/react-table @atscript/db-client
pnpm add -D @atscript/core @atscript/typescript @atscript/db unplugin-atscript unocss @unocss/reset vunor
```

What each package does:

- **`@atscript/ui`** — framework-agnostic core (FieldResolver, FormDef, TableDef, validators).
- **`@atscript/ui-styles`** — UnoCSS preset, the `as-*` styles, baked icon set.
- **`@atscript/react-form` / `@atscript/react-table`** — the React components and hooks. They bring the package `vue` along for the state of the forms and tables; there is nothing to set up for it ([why](./installation-react#pick-your-packages)).
- **`@atscript/db-client`** — what the table asks your server with, and what a form uses to look up references.
- **`vunor`** — the internal shortcuts/styling engine atscript-ui composes its `as-*` classes on top of.
- **`@atscript/typescript`** + **`unplugin-atscript`** — compile `.as` files to `.as.d.ts` and `.as.js` (the bundler does this in-memory at dev time).
- **`@atscript/ui-fns`** — opt-in dynamic resolver (for `@ui.form.fn.*` and `@ui.form.validate`).
- **`@atscript/db`** — here only its compiler plugin, for the `@db.*` annotations of the table's schema.
- **`@unocss/reset`** — the CSS reset the styles build on.

:::

## 2. Configure atscript

::: vue

Create `atscript.config.js` at the project root. Register the TypeScript plugin (so `.as` codegen runs) and the plugins that teach the compiler their annotations: `@db.*`, `@ui.*` and `@ui.form.fn.*`. The compiler rejects a key no plugin declares:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import dbPlugin from "@atscript/db/plugin";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default {
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin()],
};
```

:::

::: react

Create `atscript.config.js` at the project root. Register the TypeScript plugin (so `.as` codegen runs) and the plugins that teach the compiler their annotations: `@ui.*`, the dynamic `@ui.form.fn.*`, and `@db.*`. The compiler rejects a key no plugin declares:

```js
// atscript.config.js
import dbPlugin from "@atscript/db/plugin";
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default {
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin()],
};
```

:::

::: vue

For workflow forms add `wfPlugin()` too, see [Installation](./installation#atscript-config).

:::

::: react

For workflow forms there is a plugin too, see [Installation](./installation-react#the-as-compiler).

:::

## 3. Wire up Vite

::: vue

The Vite config does three things: compile `.as` files (`unplugin-atscript`), auto-import primary atscript-ui components (`AsResolver`), and process UnoCSS (`UnoCSS`).

```ts
// vite.config.ts
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import UnoCSS from "unocss/vite";
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

export default defineConfig({
  plugins: [atscript(), UnoCSS(), vue(), Components({ resolvers: [AsResolver()] })],
});
```

`AsResolver()` only auto-imports Tier-1 components — the ones you write as tags: `<AsForm>`, `<AsField>`, `<AsIterator>`, `<AsTable>`, `<AsTableRoot>`, `<AsWindowTable>`, `<AsFilters>`, `<AsPresetPicker>`, `<AsWfForm>`. Default field components (`AsInput`, `AsSelect`, …) and composables (`useAsForm`, `useTable`, …) are always explicit imports — see [Installation](./installation#asresolver-—-auto-imports) for the rationale.

:::

::: react

Two plugins next to the one of React: one compiles `.as` files, one makes the styles.

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), UnoCSS(), react()],
});
```

:::

## 4. Wire up UnoCSS

Add `asPresetVunor()` to `uno.config.ts`:

```ts
// uno.config.ts
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: {
    filesystem: ["src/**/*.{vue,ts,tsx}"],
  },
  presets: asPresetVunor(),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

`asPresetVunor()` returns a `Preset[]` — **do not wrap it in another array**. The preset bundles the vunor shortcuts engine + an extractor that scans your sources for atscript-ui imports and pulls in the matching per-component class lists from the safelist. See [Styling](/styling/installation) for theme tuning, icon overrides, and `excludeComponents`.

## 5. App entry

::: vue

```ts
// src/main.ts
import { createApp } from "vue";
import { installDynamicResolver } from "@atscript/ui-fns";
import App from "./App.vue";
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";

installDynamicResolver();
createApp(App).mount("#app");
```

:::

::: react

```tsx
// src/main.tsx
import { installDynamicResolver } from "@atscript/ui-fns";
import { createRoot } from "react-dom/client";
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import { App } from "./app";

installDynamicResolver();
createRoot(document.getElementById("root")!).render(<App />);
```

:::

::: warning installDynamicResolver
`installDynamicResolver()` activates `@ui.form.fn.*` and `@ui.form.validate` — both compile annotation strings into runtime functions via `new Function`. Only call it if you trust every `.as` file in your build. Skip the call (and the import) if you only use static annotations.

**SSR**: call it from both the client and the server entry (`entry-client` and `entry-server`). Forms render on the server too, and the server HTML must resolve the same values the client hydrates — see [Install the resolver](/forms/dynamic-fields#install-the-resolver).
:::

## 6. Your first form

Create `src/forms/contact.as`:

```atscript
@meta.label 'Contact'
@ui.form.submit.text 'Send'
export interface Contact {
    @meta.label 'Name'
    @ui.form.placeholder 'Jane Doe'
    @meta.required 'Name is required'
    @ui.form.order 1
    name: string

    @meta.label 'Email'
    @ui.form.placeholder 'jane@example.com'
    @meta.required 'Email is required'
    @ui.form.order 2
    email: string.email

    @meta.label 'Message'
    @ui.type 'textarea'
    @expect.minLength 10, 'At least 10 characters'
    @ui.form.order 3
    message: string
}
```

::: vue

Render it in a view:

```vue
<!-- src/views/Contact.vue -->
<script setup lang="ts">
import { createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Contact } from "../forms/contact.as";

// The component for each field type: the default set.
const types = createDefaultTypes();
// `def` describes what to render; `formData` is the wrapped container `{ value }`.
const { def, formData } = createAsFormDef(Contact);

// `@submit` fires once the type's own validation passes, with the form's data.
function onSubmit(data: Contact) {
  console.log("Submitted:", data);
}
</script>

<template>
  <AsForm :def="def" :form-data="formData" :types="types" @submit="onSubmit" />
</template>
```

Show the view in the app:

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import ContactView from "./views/Contact.vue";
</script>

<template>
  <ContactView />
</template>
```

:::

::: react

Render it in a component:

```tsx
// src/contact-form.tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./forms/contact.as";

// The component for each field type: the default set. One map for the whole app.
const types = createDefaultTypes();

export function ContactForm() {
  // `def` describes what to render; `formData` holds the data, in a container `{ value }`.
  const { def, formData } = useAsFormDef(Contact);
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      // Called once the type's own validation passes, with the form's data.
      onSubmit={(data) => console.log("Submitted:", data)}
    />
  );
}
```

Show it in the app:

```tsx
// src/app.tsx
import { ContactForm } from "./contact-form";

export function App() {
  return <ContactForm />;
}
```

:::

Start the dev server (`pnpm dev`) and the form is on the page. What you get out of the box:

- Labels and placeholders from `@meta.label` / `@ui.form.placeholder`.
- Required + length validation from `@meta.required` / `@expect.minLength`.
- A textarea instead of a single-line input on `message` because `@ui.type 'textarea'`.
- A submit button labeled `Send` (from `@ui.form.submit.text`).
- Field ordering from `@ui.form.order`.

::: details Where to look next for more form patterns
The full forms guide at [/forms/](/forms/) covers arrays, nested objects, unions, refs, dynamic fields, and validation with runnable examples. For the edit-form end of the spectrum — loading a row, sending a PATCH with `$cas`, and mapping server errors back onto fields — jump to [the canonical example](/forms/canonical-example).
:::

## 7. Build the schemas

When you change a `.as` file at dev time, `unplugin-atscript` regenerates the runtime descriptor in-memory and HMR picks it up. For production builds, run `asc` to emit `.as.d.ts` files alongside your sources so TypeScript can resolve the imports:

```bash
npx asc
```

You only need to run this when types change. The vite plugin handles the rest. Keep `"skipLibCheck": true` in the
`tsconfig.json`, as the Vite templates have it: the types of `@atscript/db`, which come with
`@atscript/db-client`, use some of Node.js, which the project of a browser app does not have.

## 8. Your first table

Annotate a `.as` schema. With [atscript-db](https://db.atscript.dev) on the server, the same file is your DB table. [A server for tables and forms](./server) has a complete one, which runs in the same Vite dev server.

```atscript
// src/schemas/Product.as
@db.table 'products'
export interface Product {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Name'
    @db.index.fulltext 'products_search'
    name: string

    @meta.label 'SKU'
    @db.index.unique 'products_sku_idx'
    sku: string

    @meta.label 'Price'
    @db.amount.currency 'USD'
    @db.column.precision 10, 2
    price: decimal

    @meta.label 'Tags'
    tags: string[]

    @meta.label 'Created'
    @db.default.now
    createdAt: number.timestamp
}
```

Render the table. `<AsTableRoot>` owns query state (filters, sort, pagination); `<AsTable>` renders the rows:

::: vue

```vue
<!-- src/views/Products.vue -->
<template>
  <AsTableRoot url="/api/products">
    <div class="filters">
      <AsFilters :filter-fields="['sku', 'price']" />
    </div>
    <AsTable />
  </AsTableRoot>
</template>
```

Add it to the app:

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import ContactView from "./views/Contact.vue";
import ProductsView from "./views/Products.vue";
</script>

<template>
  <ContactView />
  <ProductsView />
</template>
```

:::

::: react

```tsx
// src/products.tsx
import { AsFilters, AsTable, AsTableRoot } from "@atscript/react-table";

export function Products() {
  return (
    <AsTableRoot url="/api/products">
      <div className="filters">
        <AsFilters filterFields={["sku", "price"]} />
      </div>
      <AsTable />
    </AsTableRoot>
  );
}
```

Add it to the app:

```tsx
// src/app.tsx
import { ContactForm } from "./contact-form";
import { Products } from "./products";

export function App() {
  return (
    <>
      <ContactForm />
      <Products />
    </>
  );
}
```

:::

What this does:

- `AsTableRoot` reads the table from the endpoint: it fetches `/meta`, which carries the field metadata and the serialized `Product` type, and builds a `TableDef` from it. Every annotated field becomes a column candidate.
- `AsFilters` renders a filter input per listed field. Without `filterFields` it shows the fields the user adds in the settings of the table. The filter input for each field is inferred from its type — string → text, number → range, enum → multi-select. It has no element of its own; the one around it sets the row and the space: `.filters { display: flex; flex-wrap: wrap; gap: 0.5rem; }`.
- `AsTable` renders the header and the rows of the current page. Each column's header menu sorts and filters it. Pair it with a [pagination of your own](/tables/pagination#build-your-own-pagination), or use `<AsWindowTable>`, which loads more as the user scrolls: see [Pagination](/tables/pagination).
- The `url="/api/products"` is a [`moost-db`](https://db.atscript.dev/http/) REST endpoint. The table writes its filter/sort/page state as a [Uniquery](https://db.atscript.dev) query string and reads the page back as `{ data, count }`.

::: tip Don't have a server yet?
[Copy this one](./server). Or pass your own fetcher as `queryFn` (the table still reads the `/meta` shape), or render rows you already have with `rows` and `columns` and no endpoint at all. See [Query function](/tables/query-function) for both.
:::

## What's next

- [The `.as` file](./the-as-file) — the five annotation families (`@meta.*`, `@expect.*`, `@ui.*`, `@db.*`, `@wf.*`) and how they compose.

::: react

- [What stays the same between renders](./react-renders) — the one rule to know before the second form.

:::

- [Forms](/forms/) — field types, arrays, nested objects, unions, dynamic fields, custom components.
- [Tables](/tables/) — filtering, sorting, custom cells, presets, URL state, value-help.
- [Workflows](/workflows/) — multi-step HTTP forms with server-driven state.
- [Styling](/styling/) — theme, icons, pre-built CSS, `as-*` shortcuts.
