<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/vue-table

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Type-driven table components for Vue 3 — sorting, filters, column settings, saved views, selection, actions, totals and charts, all from an atscript-annotated `.as` type.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo. Built on [`@atscript/ui`](../ui) and [`@atscript/ui-table`](../ui-table).

## What it provides

- `<AsTableRoot>` runs a table and renders no rows; `<AsTable>`, `<AsWindowTable>` (one scrollbar over all rows, only those in view are in the page), `<AsAnalyticalTable>` (totals per group), `<AsKpis>` (key figures, better or worse than before), `<AsChart>`, `<AsFilters>`, `<AsTableActions>` and `<AsPresetPicker>` go inside it
- `<AsStatusBadge>`: a word with the color and the icon of a status, anywhere on a page
- Default cell renderers (`AsCellDate`, `AsCellNumber`, `AsCellArray`, …) and dialogs (`AsFilterDialog`, `AsConfigDialog`, `AsPresetDialog`, …), which you can replace one by one; each is also at `@atscript/vue-table/as-*`
- Composables for markup of your own: `useTableContext` (the state of the table around it, and the functions that change it), `useTableRenderer`, `useTableTotals`, `useTableKpis`, `useTableChart`, …

## Install

```sh
pnpm add @atscript/vue-table
```

Peer requirements: `vue@^3`, `reka-ui@^2`, `@tanstack/vue-virtual@^3`, `@vueuse/core`, `@atscript/vue-form` with its own peers, `@atscript/db-client`, `@uniqu/core`.

## License

MIT © Artem Maltsev
