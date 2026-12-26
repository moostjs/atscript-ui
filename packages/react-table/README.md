<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/react-table

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Type-driven tables for React 19: sorting, filters, column settings, presets, selection and row actions, all from an atscript-annotated `.as` type that your server serves.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. Forms are in [`@atscript/react-form`](../react-form).

## What it provides

- `<AsTableRoot>` runs a table and renders no rows; `<AsTable>`, `<AsWindowTable>` (one scrollbar over all rows, only those in view are in the page), `<AsAnalyticalTable>` (totals per group), `<AsKpis>` (key figures, better or worse than before), `<AsChart>`, `<AsFilters>`, `<AsTableActions>` and `<AsPresetPicker>` go inside it
- `<AsStatusBadge>`: a word with the color and the icon of a status, anywhere on a page
- Cell renderers and dialogs (`AsCellDate`, `AsFilterDialog`, `AsConfigDialog`, …), which you can replace one by one through `types`, `components` and `controls`; each is also at `@atscript/react-table/as-*`
- Hooks for a table with markup of your own: `useTable`, `useTableState`, `useAsTableGrid`, `useAsTableRows`, …

## Install

```sh
pnpm add @atscript/react-table @atscript/react-form @atscript/ui-styles @atscript/db-client @atscript/typescript
```

Peer requirements: `react@^19`, `react-dom@^19`, `@atscript/react-form`, `@atscript/db-client`, `@atscript/typescript`.

## Use

```tsx
import "@atscript/ui-styles/css/table";
import { AsFilters, AsTable, AsTableRoot, createDefaultCellTypes } from "@atscript/react-table";

const types = createDefaultCellTypes();

export function Products() {
  return (
    <AsTableRoot url="/db/tables/products" types={types} defaultFilterFields={["name", "status"]}>
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <AsFilters />
      </div>
      <AsTable select="multi" />
    </AsTableRoot>
  );
}
```

`url` is the endpoint of a table or view served by `@atscript/moost-db`. For rows the app already has, give `rows` and `columns` instead.

The styles build on a CSS reset, such as `@unocss/reset/tailwind.css`. An app with UnoCSS uses the preset of [`@atscript/ui-styles`](../ui-styles) in place of the CSS file.

## License

MIT © Artem Maltsev
