<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/react-form

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Type-driven forms for React 19: fields, validation, arrays, unions and change tracking, all from an atscript-annotated `.as` type.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. Tables are in [`@atscript/react-table`](../react-table), workflows in [`@atscript/react-wf`](../react-wf).

## What it provides

- `<AsForm>` renders the form of a type; `<AsFormRoot>`, `<AsField>` and `<AsIterator>` are its parts, for a layout of your own
- A component for each field type (`AsInput`, `AsSelect`, `AsDate`, `AsArray`, …), which you can replace one by one through `types` and `components`; each is also at `@atscript/react-form/as-*`
- Hooks for a form with markup of your own: `useAsForm`, `useAsField`, `useAsArray`, `useAsUnion`, …

## Install

```sh
pnpm add @atscript/react-form @atscript/ui @atscript/ui-styles @atscript/db-client @atscript/typescript
pnpm add -D unplugin-atscript
```

Peer requirements: `react@^19`, `react-dom@^19`, `@atscript/db-client`, `@atscript/typescript`.

## Use

```atscript
// contact.as
@meta.label 'Contact'
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is needed'
    name: string

    @meta.label 'Phones'
    phones: string[]
}
```

```tsx
import "@atscript/ui-styles/css/form";
import { AsForm, createDefaultTypes, useAsFormDef } from "@atscript/react-form";
import { Contact } from "./contact.as";

const types = createDefaultTypes();

export function ContactForm({ onSave }: { onSave: (contact: Contact) => void }) {
  const { def, formData } = useAsFormDef(Contact);
  return <AsForm def={def} formData={formData} types={types} onSubmit={onSave} />;
}
```

`unplugin-atscript` compiles the `.as` file in your bundler. The annotations of forms (`@ui.*`) come from a plugin in `atscript.config.mjs`:

```js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";

export default { rootDir: "src", plugins: [ts(), uiPlugin()] };
```

The form edits `formData` in place, and submits it once it is valid.

The styles build on a CSS reset, such as `@unocss/reset/tailwind.css`. An app with UnoCSS uses the preset of [`@atscript/ui-styles`](../ui-styles) in place of the CSS file.

## License

MIT © Artem Maltsev
