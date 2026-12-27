---
description: From an empty folder to a form on the page, with Vue or React - describe an order in an .as file, render it, submit it.
---

# Quick Start

You describe an order in an `.as` file and get a form for it: inputs, a list of lines, rules, error messages and a button.

You need Node.js 22.12 or newer.

## 1. Create an app

::: vue

```bash
npm create vite@latest my-shop -- --template vue-ts --no-interactive
cd my-shop
npm install @atscript/ui @atscript/ui-styles @atscript/vue-form @unocss/reset
npm install -D @atscript/core @atscript/typescript unplugin-atscript
```

`@atscript/vue-form` has the components, `@atscript/ui-styles` their look. The second line of packages compiles `.as` files.

:::

::: react

```bash
npm create vite@latest my-shop -- --template react-ts --no-interactive
cd my-shop
npm install @atscript/ui @atscript/ui-styles @atscript/react-form @unocss/reset
npm install -D @atscript/core @atscript/typescript unplugin-atscript
```

`@atscript/react-form` has the components, `@atscript/ui-styles` their look. The second line of packages compiles `.as` files.

:::

Create a file next to `package.json`. It tells the compiler where your types are, and which annotations they use:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default {
  rootDir: "src",
  plugins: [ts(), uiPlugin()],
};
```

And replace the Vite config, so that you can import `.as` files:

::: vue

```ts
// vite.config.ts
import vue from "@vitejs/plugin-vue";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), vue()],
});
```

:::

::: react

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [atscript(), react()],
});
```

:::

## 2. Describe an order

```atscript
// src/order.as
export interface OrderLine {
    @meta.label 'Product'
    @meta.required 'Which product?'
    product: string

    @meta.label 'Pieces'
    @expect.min 1, 'At least one'
    pieces: number.int
}

@meta.label 'New order'
@ui.form.submit.text 'Save'
export interface Order {
    @meta.label 'Due'
    @meta.required 'When is it due?'
    due: string.day

    @meta.label 'Lines'
    @ui.form.label.singular 'line'
    @expect.minLength 1, 'Add at least one line'
    lines: OrderLine[]

    @meta.label 'Note'
    @ui.type 'textarea'
    note?: string
}
```

A line that starts with `@` is an [annotation](https://atscript.dev/packages/typescript/annotations): it adds a fact to the field or type below it. Then let the compiler write the TypeScript types:

```bash
npx asc
```

## 3. Render the form

Replace these two files:

::: vue

```vue
<!-- src/App.vue -->
<script setup lang="ts">
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/vue-form";
import { Order } from "./order.as";

const types = createDefaultTypes();
const { def, formData } = createAsFormDef(Order);

function save(order: Order) {
  console.log(order);
}
</script>

<template>
  <main style="max-width: 32rem; margin: 3rem auto; padding: 0 1rem">
    <AsForm :def="def" :form-data="formData" :types="types" @submit="save" />
  </main>
</template>
```

```ts
// src/main.ts
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
import { createApp } from "vue";
import App from "./App.vue";

createApp(App).mount("#app");
```

:::

::: react

```tsx
// src/App.tsx
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Order } from "./order.as";

const types = createDefaultTypes();

export default function App() {
  const { def, formData } = useAsFormDef(Order);

  function save(order: Order) {
    console.log(order);
  }

  return (
    <main style={{ maxWidth: "32rem", margin: "3rem auto", padding: "0 1rem" }}>
      <AsForm def={def} formData={formData} types={types} onSubmit={save} />
    </main>
  );
}
```

```tsx
// src/main.tsx
import "@unocss/reset/tailwind.css";
import "@atscript/ui-styles/css/all";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

:::

`def` is the description of the form, `formData` holds what the user types, and `types` says which component shows which kind of field.

## 4. Try it

```bash
npm run dev
```

Open the address it prints, `http://localhost:5173`:

::: picture
![The form "New order" twice. First with two messages in red, "When is it due?" and "Add at least one line". Then with a date and the line "Teapot", 2 pieces.](/pictures/quick-start.webp)

1. **Press Save.** Nothing is saved, and the form says what is missing.
2. **Pick a date, add a line** and save again.

:::

The console of the browser then shows the order:

```js
{ lines: [{ product: "Teapot", pieces: 2 }], due: "2027-01-15" }
```

`save` only runs with an order that follows the rules. Send it to your server from there.

## 5. Change the type

Add a field to `Order`, below `due`:

```atscript
@meta.label 'Status'
status: 'open' | 'paid' | 'shipped'
```

The page shows a select with the three values. There is no other place to change. Run `npx asc` again, so that TypeScript knows the field too.

## Next steps

::: vue

- [Installation](./installation): styles with your own colors, tags without imports, and what each package is for.

:::

::: react

- [Installation](./installation-react): styles with your own colors, and what each package is for.
- [What Stays the Same](./react-renders): the one rule to know before the second form.
- [Next.js](./nextjs): the same form in an app with the app router.

:::

- [Core Concepts](./): the words that this documentation uses.
- [A Server for Tables and Forms](./server): save the order, and show all orders in a table.
- [Forms](/forms/): fields, rules and layout.
