# Less JavaScript and CSS

Each component is a file of its own, and a bundler leaves out what is not imported, with imports by name as well as `@atscript/<fw>-form/as-select`.

## JavaScript

**First load each page when it is opened**: Vue Router `component: () => import("./Orders.vue")`, without a router `defineAsyncComponent(() => import("./Orders.vue"))`; React `lazy(() => import("./orders"))` (default export) in `<Suspense>`. Pages that `App` imports directly put the code of all fields, tables and charts into the first download (about 350 KB gzipped). It helps pages without our components most (Vue 40 KB, React 80 KB); a form alone is about 230 to 255 KB, a table 275 to 315 KB. Then:

| Fact                                                                                                                                                                                                                                  | So                                                                                                                                                   |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| The dialogs of `<AsTableRoot>` load when first opened (settings, filter, saved views, rows of a group, export), the writer of Excel files with the first export, the one with the form of an action when the table has such an action | nothing to do. `AsConfirmDialog` is small and always there                                                                                           |
| A dialog in `controls` is in the bundle of the page                                                                                                                                                                                   | pass only what you replace, never all of `createDefaultControls()` (Vue): it makes every dialog load at once                                         |
| `null` in `controls` leaves a dialog out                                                                                                                                                                                              | `controls={{ configDialog: null }}` / `:controls="{ configDialog: null }"`; also `filterDialog`, `presetDialog`, `confirmDialog`, `actionFormDialog` |
| `createDefaultTypes()` and `createDefaultCellTypes()` name every field and cell                                                                                                                                                       | write a map: `{ text: AsInput, number: AsNumber, object: AsObject }`. Always with `object`. A type without an entry shows "No component for type …"  |
| Cells come with `<AsTable>`, not with `<AsTableRoot>`                                                                                                                                                                                 | an own list inside the root has none of them                                                                                                         |
| Vue: `AsActionFormDialog` is only at `@atscript/vue-table/as-action-form-dialog`                                                                                                                                                      | importing it brings all of `@atscript/vue-form` into a table-only page                                                                               |
| A late part can fail to load after a release                                                                                                                                                                                          | keep the files of the last release for a while                                                                                                       |

## CSS with UnoCSS

Only styles of components that UnoCSS finds are made: by an import, a tag, or a call of `createDefaultTypes()`, `createDefaultCellTypes()`, `createDefaultControls()` in a file that `content.pipeline.include` covers. A component brings the styles of everything it may show, so `<AsTableRoot>` brings those of its dialogs.

`excludeComponents` leaves components out. **It wins over every import and tag in the whole app**: name only what no page shows.

```ts fragment
// uno.config.ts
presets: asPresetVunor({ excludeComponents: ["as-config-dialog", "as-preset-dialog"] }),
```

| Your app                                 | Exclude                                                                                                                                                                                                                                                 |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| never opens the dialogs of a table       | `as-config-dialog`, `as-filter-dialog`, `as-preset-dialog`, `as-action-form-dialog`, `as-group-rows-dialog`: about a quarter of the styles of a table                                                                                                   |
| shows its own list in `<AsTableRoot>`    | these four, and of `as-table-header-cell`, `as-table-cell-value`, `as-row-actions`, `as-column-menu`, `as-filter-field`, `as-filter-input`, `as-cell-array`, `as-cell-date`, `as-cell-json`, `as-cell-number`, `as-cell-union` those that no page shows |
| has cells of its own in `<AsTable>`      | the replaced `as-cell-…`; keep `as-table-cell-value` and `as-row-actions`                                                                                                                                                                               |
| has workflows with few kinds of fields   | the fields that no form shows: `as-array`, `as-union`, `as-tuple`, `as-ref`, … A shorter `types` map does not do it: `<AsWfForm>` brings the styles of all fields                                                                                       |
| replaced a built-in component everywhere | that component                                                                                                                                                                                                                                          |

Keep `as-confirm-dialog`: actions with a question use it. The names are typed (`AsComponentName`). The pre-built stylesheets cannot be reduced: take the one for your package ([prebuilt-css.md](../../atscript-ui-styles/references/prebuilt-css.md)).
