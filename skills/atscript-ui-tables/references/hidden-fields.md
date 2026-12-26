# Fields hidden by role

Only the staff may see `cost`. **The server hides it, with four steps** (skill `atscript-db`: field access): refuse it in queries and leave it out of rows; the same for related rows; refuse to write it; take it out of `/meta`. Without the last one the table asks for the column and gets an error. A column left out in the browser, or `@ui.table.exclude`, protects nothing.

The table follows by itself. A field is there when it stands in `fields` of `/meta` without `writeOnly`: else no column, no filter, no sorting, and nothing in the row for a cell. As `/meta` depends on the user, call `setMetaCacheIdentity`: [data.md](data.md#another-user-signs-in).

**A saved view or a link that names a hidden field still works.** What cannot be used is left out, so the user sees more rows, never fewer. Tell them:

- Vue `<AsTableRoot @fields-dropped="({ fields }) => (missing = fields)">`, React `onFieldsDropped={({ fields }) => setMissing(fields)}`; then "Not available to you: …" in an element with `role="status"`.
- Called once for each view or link that lost something. The report has `source` (`"preset"`, `"url"`, or `"model"` for the `grouping` of the page), `presetId`, `fields`, `columns`, `filterFields`, `filters`, `residual`, `sorters`, `grouping`. Type `DroppedFieldsReport`.
- **The name of the field and the value in its filter are not secret**: they stand in the view and in the link. If that is too much, limit who may publish: [presets-server.md](presets-server.md).

|                                    |                                                                                                                                                       |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| A condition over several fields    | goes as a whole                                                                                                                                       |
| No column is left                  | the table shows all it has                                                                                                                            |
| [Totals](totals.md)                | count only the rows this user may read; a hidden field makes no groups and has no total. Nor has an amount whose currency is hidden                   |
| The stored view                    | stays as it is, and does not count as changed. "Save" by an owner without the right keeps the hidden parts, "Save as…" stores only what the user sees |
| The address                        | stays until the user changes the table. A plain `cost=5` is left out without a report                                                                 |
| **`forceFilters`, `forceSorters`** | are **not** left out: the server refuses the request. Use fields that every role reads, or make them depend on the role                               |
| Filters your code sets             | stay in the state, are not sent, and give no report                                                                                                   |
