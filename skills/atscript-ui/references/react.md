React 19 app: packages, Vite, Next.js, styles, language, and the rules of rendering that forms, tables and workflows share. Per domain: [forms](../../atscript-ui-forms/references/react.md), [tables](../../atscript-ui-tables/references/react.md), [workflows](../../atscript-ui-wf/references/react.md).

## Install

| Goal                              | Client packages                                                                                                                                     |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Every app                         | `pnpm add @atscript/ui @atscript/ui-styles @atscript/db-client @atscript/typescript` + `pnpm add -D @atscript/core unplugin-atscript @unocss/reset` |
| Forms                             | `@atscript/react-form`                                                                                                                              |
| Tables                            | `@atscript/react-table` + `@atscript/react-form`                                                                                                    |
| Workflows                         | `@atscript/react-wf` + `@atscript/react-form`                                                                                                       |
| Sign-up / sign-in fields          | `@atscript/react-aooth` + `@atscript/react-form` + `@atscript/ui-fns`; `qrcode` for `AsQrCode`                                                      |
| `@ui.form.fn.*`, `@ui.table.fn.*` | `@atscript/ui-fns`, the same version as the others                                                                                                  |
| Styles built with UnoCSS          | `pnpm add -D unocss vunor`                                                                                                                          |

`vue` in the lockfile is right: `@atscript/react-form` keeps its state with Vue's reactivity. Don't import it, add it or remove it; there must be ONE copy (`pnpm why vue`), else fields stop following each other. `@atscript/ui-core` is internal: never import it.

`atscript.config.*`, the plugins per annotation, `installDynamicResolver()` and the server packages are the same for both frameworks: [getting-started.md](getting-started.md). There skip `AsResolver` / `unplugin-vue-components` (Vue templates only) and the locale section.

## Vite

```ts
// vite.config.ts
import react from "@vitejs/plugin-react";
import atscript from "unplugin-atscript/vite";
import UnoCSS from "unocss/vite";
import { defineConfig } from "vite";

export default defineConfig({ plugins: [atscript(), UnoCSS(), react()] });
```

```ts
// uno.config.ts
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { defineConfig } from "unocss";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  // `.ts` files too: by default UnoCSS reads none, e.g. a `types.ts` with `createDefaultTypes()`
  content: { pipeline: { include: [/\.(tsx?|as)($|\?)/] } },
  presets: asPresetVunor(), // already an array
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

```tsx
// main.tsx
import { installDynamicResolver } from "@atscript/ui-fns"; // only with @ui.form.fn.* / @ui.table.fn.*
import { createRoot } from "react-dom/client";
import "@unocss/reset/tailwind.css"; // required
import "virtual:uno.css"; // without UnoCSS: import "@atscript/ui-styles/css/all"
import { App } from "./app";

installDynamicResolver();
createRoot(document.getElementById("root")!).render(<App />);
```

Without UnoCSS drop `uno.config.ts` and its plugin; keep the reset. Types: `npx asc -f dts` writes the `.as.d.ts` files; run it after a type changed and before `tsc`; `tsconfig.json` needs `"skipLibCheck": true` (else the types of `@atscript/db` ask for those of Node.js).

## Next.js (app router)

| #   | Rule                                                                                                                                                                                                                                           |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| N1  | Every file that uses a component or a hook of the packages starts with `"use client"`. The server renders forms (values included); a table renders as loading there, and a workflow as nothing.                                                |
| N2  | A compiled `.as` type is code, not data: never a prop from a server component. Import it on the side that uses it, pass plain data.                                                                                                            |
| N3  | webpack (recommended): `import atscript from "unplugin-atscript/webpack"`, `config.plugins.push(atscript())` in `next.config.mjs`; scripts `asc && next dev --webpack`, `asc && next build --webpack` (without the flag Next takes Turbopack). |
| N4  | Turbopack can't run the plugin: `asc -f dts,js` before Next, with `rootDir: "forms"`, `outDir: "../generated"` in `atscript.config.mjs`; import from `generated/….as`. Never next to the sources ("Unknown module type").                      |
| N5  | Styles in `app/layout.tsx`: `import "@unocss/reset/tailwind.css"; import "@atscript/ui-styles/css/all";`.                                                                                                                                      |
| N6  | One `"use client"` providers file holds `<AsLocaleProvider locale="en">` and, at module level, `installDynamicResolver()`: it runs on both sides. ALWAYS name the locale, else server and browser format numbers differently.                  |
| N7  | Save with a server action called from `onSubmit`, not `<form action>`: the data is typed and nested. The action validates again: `const v = Contact.validator(); v.validate(data, true)`, and may return errors by path for `errors`.          |
| N8  | What is typed or autofilled before the script runs becomes the form's, in `<AsForm>` and in `<form {...form.formProps}>`: write no code for it. A submit that early is a POST that saves nothing.                                              |

```tsx
// contact-form.tsx, rendered by a server component: <ContactForm contact={row} />
"use client";

import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { useState, useTransition } from "react";
import { saveContact } from "./actions"; // "use server"
import { Contact } from "../../forms/contact.as";

const types = createDefaultTypes();

export function ContactForm({ contact }: { contact?: Contact }) {
  const { def, formData } = useAsFormDef(Contact, {
    data: contact,
    mode: contact ? "edit" : "create",
  });
  const [errors, setErrors] = useState<Record<string, string>>();
  const [saving, startSaving] = useTransition();
  return (
    <AsForm
      def={def}
      formData={formData}
      types={types}
      errors={errors}
      loading={saving}
      onSubmit={(data) => startSaving(async () => setErrors(await saveContact(data)))}
    />
  );
}
```

```atscript
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is required'
    name: string
}
```

## Rules of rendering

| #   | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| R1  | **`types`, `components`, `controls`, `cells`, `headers` and every component in them live outside of your component** (or in `useMemo`). A component made while rendering is another one each time: the field remounts and loses its focus.                                                                                                                                                                                                                   |
| R2  | **`def` + `formData` come from `useAsFormDef(type)`**, never from `createAsFormDef()` in the body of a component: that starts the form over at each render.                                                                                                                                                                                                                                                                                                  |
| R3  | **Callbacks may be new at every render** (`onSubmit`, `onSortersChange`, `render…`): the last one is called. Don't wrap them in `useCallback`. Exception: `translate` of `<AsLocaleProvider>`, define it outside.                                                                                                                                                                                                                                            |
| R4  | **A handle acts, a state hook shows.** `useAsForm` / `useTable` return a handle that never changes (that of `useTable` with `rows`: another one when the rows are others) and never renders your component. While rendering read `useAsFormState(select, form?)` / `useTableState(select, table?)`; in event handlers `form.getState()` / `table.getState()`. With the React Compiler `form.getChanges()` in the body is stale for good.                     |
| R5  | **`select` returns a value, a part of the state, or a new object or array of them**: `(s) => s.pagination`, `(s) => ({ total: s.totalCount, page: s.pagination.page })`. The component renders when one of its parts is another. Rows made with `map` while rendering: `useMemo`, a must when they have functions or elements in them, else "Maximum update depth exceeded" (the console names what is new each time).                                       |
| R6  | **Another record, table or workflow → another `key`** on the component. Changing `url`, `name` or `path` alone does nothing (tables, workflows).                                                                                                                                                                                                                                                                                                             |
| R7  | **Hooks, not refs or slots.** There is no ref to a form or table: make the handle outside (`const form = useAsForm(…)`, `<AsForm form={form} …>`) or take it inside with `useAsFormContext()`, `useTableContext()`, `useWfFormContext()`. A handle has functions only, for events; what shows is read with `useAsFormState(select, form?)`, `useTableState(select, table?)`, `useWfFormState(select, wf?)`. One handle belongs to one component on the page. |
| R8  | **`useTracked(() => …)`** (`@atscript/react-form`) follows a function that reads the form (`displayText`, `resolveProp` of `useAsFieldScope()`). Called bare while rendering, its result doesn't update. Never import from `/reactivity` or `/internal` of a package: they are not for apps.                                                                                                                                                                 |

## Language

```tsx
import { AsLocaleProvider } from "@atscript/react-form";
import { AsCellLocaleProvider } from "@atscript/react-table"; // tables: language + time zone of the cells
import type { ReactNode } from "react";
import { i18n } from "./i18n";

const translate = (id: string, params?: Record<string, unknown>) =>
  i18n.exists(id) ? i18n.t(id, params) : undefined;

export function Localized({ locale, children }: { locale: string; children: ReactNode }) {
  return (
    <AsLocaleProvider locale={locale} translate={translate}>
      <AsCellLocaleProvider locale={locale} timeZone="Europe/Amsterdam">
        {children}
      </AsCellLocaleProvider>
    </AsLocaleProvider>
  );
}
```

- Another `locale` re-renders built-in texts, numbers, dates and the texts of compiled types in place: no remount, a form keeps what was typed. **A mounted table does NOT read `/meta` again** (column titles, option and action labels stay): `<AsTableRoot key={locale} …>` with the `locale` the provider gets (with `useTable`: on the component that calls it). When the texts of `translate` change, pass another function.
- `useAsLocale()` → `{ locale, t }`: `t("UI_CANCEL")`. `useAsModelTexts()` → last argument of `fieldText` / `variantLabel` for model texts you render yourself.
- A form whose TYPE is fetched per language: `useAsFormDef(type, { dataKey: "/api/orders/17" })` keeps the typed data across the new type. `dataKey` names the source and the record; without it another type starts with new data.
- SSR with your own server: `ssrContext={obj}` on the provider, then `getAsServedTexts(obj)` → `served` in the browser (escape `<` in the JSON). Next.js needs neither.
- Text ids, server translation, `$i18n`: [i18n.md](i18n.md) (its `provideAsLocale` is this provider).

## Imports

Components and hooks come from the package, or one per file: `@atscript/react-form/as-select`, `@atscript/react-table/as-cell-date`, `@atscript/react-wf/as-wf-form`. react-form re-exports from `@atscript/ui` what forms need: `fieldOf`, `isObjectField` / `isArrayField` / `isTupleField` / `isUnionField`, `optKey`, `optLabel`, `optionValue`, `variantLabel`, `META_LABEL`, `UI_FORM_FN_LABEL`, `setDefaultClientFactory`, `setDefaultOptionalMode` and the types `FormDef`, `FormFieldDef`. `setDefaultClientFactory` serves tables, forms and pickers alike.

## See also

https://ui.atscript.dev/guide/installation-react, https://ui.atscript.dev/guide/react-renders, https://ui.atscript.dev/guide/nextjs.
