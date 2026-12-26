<p align="center">
  <a href="https://ui.atscript.dev" target="_blank" rel="noopener">
    <img src="https://ui.atscript.dev/logo.svg" alt="Atscript UI" height="96" />
  </a>
</p>

# @atscript/ui-table

📚 **Documentation:** [ui.atscript.dev](https://ui.atscript.dev)

Framework-agnostic table model for atscript-driven UIs — filters and their queries, saved views, groups and totals.

Part of the [atscript-ui](https://github.com/moostjs/atscript-ui) monorepo.

## What it provides

- **Filter model** — `FieldFilters`, `FilterCondition`, and the conditions that fit a column
- **`filtersToUniqueryFilter`** — makes a [`@uniqu/core`](https://github.com/moostjs/uniqu) filter of them, which the server understands
- **Saved views** — `toWireSnapshot` and `fromWireSnapshot`: columns with their widths, shown filters, conditions, sorting, rows per page and groups. Not the search text, the page or the selection
- **Totals and charts** — the model of groups and totals, and their queries
- **The address** — the state of a table as a query string, and back

Like [`@atscript/ui`](../ui), this is **pure TypeScript** — the components are in [`@atscript/vue-table`](../vue-table) for Vue 3 and [`@atscript/react-table`](../react-table) for React 19.

## Install

```sh
pnpm add @atscript/ui-table
```

Peer requirements: `@atscript/db-client`, `@uniqu/core`.

## License

MIT © Artem Maltsev
