---
name: atscript-ui-tables
description: >-
  Data tables from `.as` types with `@atscript/vue-table` (Vue) or
  `@atscript/react-table` (React). Use for `<AsTableRoot>`, `<AsTable>`,
  `<AsWindowTable>`, `<AsFilters>`, `<AsTableActions>`, `<AsPresetPicker>`,
  `useTable`, `useTableState`; paging, endless scrolling, sorting, search,
  filters, date ranges, refresh; cells and columns (`@ui.table.*`,
  `createDefaultCellTypes`, `displayColumns`); row and bulk actions
  (`@DbAction`, `rowActions`, `@action`), "select all matching"; totals per
  group, KPI tiles, dashboards (`<AsAnalyticalTable>`, `<AsKpis>`), charts
  (`<AsChart>`, `useTableChart`); Excel and CSV export; the table in the URL
  (`useTableUrlQuery`); saved views (`preset`), `useAppPrefs`; `queryFn`,
  `forceFilters`, local `rows`; own design: cards on a phone, own `<table>`
  (headless), dialogs (`controls`); editing a row in a form. Out of scope:
  set-up and annotations (`atscript-ui`), forms (`atscript-ui-forms`), colors
  and classes (`atscript-ui-styles`), the server behind `/meta` and
  `@DbAction` (`atscript-db`).
---

# atscript-ui-tables

`<AsTableRoot>` asks an address for the columns (`/meta`) and the rows (`/pages`) and holds what the user has chosen. `<AsTable>`, `<AsFilters>` and your own components inside it show that state and change it. You write no list of columns: the type on the server and the rights of the user give them.

**The table is logic first; the look is yours.** Columns, queries, filters, sorting, pages, selection, actions, saved views and totals live in a public state, with composables and hooks around it. `<AsTable>` is one look on top of them. Keep it, replace one cell, or write all the markup yourself: the logic stays the same. A design of your own, or a phone layout, is no reason to write lists by hand. Cards, an own `<table>`: [own-ui.md](references/own-ui.md).

The app's `package.json` decides: `@atscript/react-*` or `react` → read [react.md](references/react.md) too; `@atscript/vue-*` or `vue` → skip every `react*.md`. Packages, compiler, Vite: [getting-started.md](../atscript-ui/references/getting-started.md) of `atscript-ui`. A server for `/api/orders`, with the type `Order` of all examples here: [server.md](../atscript-ui/references/server.md) there. Every annotation: [annotations.md](../atscript-ui/references/annotations.md#tables) there.

## A page to start from

Vue:

```vue
<!-- src/OrdersPage.vue -->
<script setup lang="ts">
import {
  AsFilters,
  AsTable,
  AsTableActions,
  AsTableRoot,
  createDefaultCellTypes,
} from "@atscript/vue-table";
import TablePages from "./TablePages.vue"; // your own: references/pages-sorting-search.md

const types = createDefaultCellTypes();
</script>

<template>
  <AsTableRoot
    v-slot="{ showConfigDialog }"
    url="/api/orders"
    :types="types"
    :filter-fields="['status', 'due']"
    :row-value-fn="(row) => row.id"
  >
    <!-- AsFilters has no element of its own: the one around it lays the inputs out. `fold`: one line on a phone -->
    <div style="display: flex; flex-wrap: wrap; gap: 0.5rem">
      <AsFilters />
      <AsTableActions />
      <button type="button" @click="showConfigDialog()">Settings</button>
    </div>
    <AsTable select="multi" row-actions-column="last" />
    <TablePages />
  </AsTableRoot>
</template>
```

React:

```tsx
// src/orders-page.tsx
import {
  AsFilters,
  AsTable,
  AsTableActions,
  AsTableRoot,
  createDefaultCellTypes,
  useTableContext,
} from "@atscript/react-table";
import { TablePages } from "./table-pages"; // your own: references/pages-sorting-search.md

const types = createDefaultCellTypes(); // outside of the component

export function OrdersPage() {
  return (
    <AsTableRoot
      url="/api/orders"
      types={types}
      defaultFilterFields={["status", "due"]}
      rowValueFn={(row) => row.id}
    >
      {/* AsFilters has no element of its own: the one around it lays the inputs out */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: "0.5rem" }}>
        <AsFilters />
        <AsTableActions />
        <Settings />
      </div>
      <AsTable select="multi" rowActionsColumn="last" />
      <TablePages />
    </AsTableRoot>
  );
}

function Settings() {
  const table = useTableContext();
  return (
    <button type="button" onClick={() => table.showConfigDialog()}>
      Settings
    </button>
  );
}
```

## Rules

| #   | Rule                                                                                                                                                                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1   | **`<AsTable>` has no buttons for pages.** Without a pager of yours only the first 25 rows can be reached.                                                                                                                |
| 2   | **Write the state, never call `query()` to apply it.** The table sees each change and asks once. `query()` is for one case: the rows on the server have changed.                                                         |
| 3   | **Give the state a new array or object.** `sorters.value.push(…)` or `pagination.value.page = 2` loads nothing.                                                                                                          |
| 4   | **Which filter inputs show (`filterFields`) and which conditions hold (`filters`) are two things.** Hiding an input keeps its condition. Never clean one up after the other.                                             |
| 5   | **A row has the fields of the visible columns and the key, nothing else.** What a cell, `rowClass`, a card or an action needs besides: `@ui.table.selectWith` or `alwaysSelected`.                                       |
| 6   | **Return the key from `rowValueFn`** when the page needs keys, or when picked rows may no longer be loaded. Without it `selectedRows` holds the rows themselves, known by their `@meta.id`. Local `rows` always need it. |
| 7   | **The table shows no message after an action**, also when the server refuses. Listen to `@action` / `onAction` and say it.                                                                                               |
| 8   | **Run actions with `trigger`**, never `invoke` from a button: `invoke` asks nothing and checks nothing. Test `action.disabledReason`, not `action.disabled`.                                                             |
| 9   | **Nothing in the page protects data.** Columns left out, `forceFilters`, `rowActions`, `rowSelectable` only change what is shown. The server limits rows, fields and actions.                                            |
| 10  | **What goes into a slot `#cell-…` or into `cells` stands inside the `<td>`. A cell component makes the `<td>` itself.**                                                                                                  |
| 11  | **A table belongs to one `url`.** `url`, `preset`, `limit`, `displayColumns` and most options are read once: give `<AsTableRoot>` another `key` ([list](references/components.md#astableroot)).                          |
| 12  | **`preset` replaces the filters, sorting and columns your page starts with**, and needs the name of the app.                                                                                                             |
| 13  | **`controls` takes only the parts you replace.** `createDefaultControls()` as a whole puts all dialogs into the first file of the app.                                                                                   |
| 14  | A failed `/meta` is not reported to the error listener: look at `metadataError`. `<AsTable>` shows both kinds of failure by itself.                                                                                      |

## Task → file

| Task                                                                                                             | Read                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Options, models and events of a component; which can change later                                                | [components.md](references/components.md)                                                                |
| Read or change the table from code, also from outside; refresh, live refresh, failures                           | [state.md](references/state.md)                                                                          |
| Pager, page size, thousands of rows in one scrollbar, sorting, search box, best matches first                    | [pages-sorting-search.md](references/pages-sorting-search.md)                                            |
| Own API (`queryFn`), rows without a server, orders of one customer only, wait for a value                        | [data.md](references/data.md)                                                                            |
| Filter bar, what users can type, set filters from code, dates, pickers, "large and paid, or small and open"      | [filtering.md](references/filtering.md)                                                                  |
| What a cell shows, own cells, fields a cell needs, language and time zone                                        | [cells.md](references/cells.md)                                                                          |
| Which columns, order, widths, a column the server does not have                                                  | [columns.md](references/columns.md)                                                                      |
| Buttons for rows, bulk and table actions; messages, links, forms, delete, main action                            | [actions.md](references/actions.md)                                                                      |
| Checkboxes, rows that cannot be picked, all matching rows                                                        | [selection.md](references/selection.md)                                                                  |
| **A chart**: bars, columns over time, a click that filters, any chart library                                    | [charts.md](references/charts.md)                                                                        |
| **KPI tiles**: large numbers on top, better or worse than last year, a target                                    | [kpis.md](references/kpis.md)                                                                            |
| **Totals per group**, several currencies                                                                         | [totals.md](references/totals.md)                                                                        |
| **Edit a row**: open the form from the table, refresh after the save, conflicts                                  | [edit-form-occ.md](references/edit-form-occ.md)                                                          |
| CSV or Excel                                                                                                     | [export.md](references/export.md)                                                                        |
| Reload and Back keep the view, links to a filtered table, two tables on a page                                   | [url.md](references/url.md)                                                                              |
| Saved views and settings of the user, on the page                                                                | [presets.md](references/presets.md)                                                                      |
| The endpoint for them                                                                                            | [presets-server.md](references/presets-server.md)                                                        |
| Roles that see different fields                                                                                  | [hidden-fields.md](references/hidden-fields.md)                                                          |
| **A window with the key facts** of the customer that a cell names, a link to it                                  | [customization.md](references/customization.md#quick-view-of-a-record)                                   |
| What is good or bad (status of cells and rows), text for no rows, row classes, no header, dialogs of your design | [customization.md](references/customization.md)                                                          |
| Cards, a `<table>` of your own, own filter controls                                                              | [own-ui.md](references/own-ui.md); React also [react-own-ui.md](references/react-own-ui.md)              |
| React: names, rules, page around the table                                                                       | [react.md](references/react.md)                                                                          |
| One page and menu entry for each model                                                                           | [annotations.md](../atscript-ui/references/annotations.md#uinav-model-level-navigation) of `atscript-ui` |
| Bundle size                                                                                                      | [bundle-optimization.md](../atscript-ui/references/bundle-optimization.md) of `atscript-ui`              |

"An editable orders table with an edit form" = server.md, this page, `pages-sorting-search.md` (pager), `edit-form-occ.md`, and `canonical-example.md` of the forms skill, which it names.

Docs: https://ui.atscript.dev/tables/.
