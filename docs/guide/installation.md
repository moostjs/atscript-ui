---
outline: deep
---

# Installation

A full reference for wiring atscript-ui into a Vue 3 + Vite project. The [Quick Start](./quick-start) gets you running in ten minutes; this page covers every knob.

## Pick your packages

You only need the packages whose components you actually render.

| Use case                       | Install                                                                                              |
| ------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Forms only                     | `@atscript/ui` `@atscript/ui-styles` `@atscript/vue-form`                                            |
| Forms + tables                 | `@atscript/ui` `@atscript/ui-table` `@atscript/ui-styles` `@atscript/vue-form` `@atscript/vue-table` |
| Forms + tables + workflows     | + `@atscript/vue-wf` on the client, `@atscript/moost-wf` on the server                               |
| Server-side preset persistence | + `@atscript/moost-ui-presets` on the server                                                         |
| Dynamic annotations            | + `@atscript/ui-fns` (opt-in: enables `@ui.fn.*` and `@ui.form.validate`)                            |

Every flavour also wants `vunor` (the internal shortcuts engine atscript-ui composes against) and `@atscript/db-client`, a table app `@uniqu/core` too, and `unocss`, `unplugin-atscript`, `unplugin-vue-components`, and `@atscript/typescript` as dev deps:

```bash
pnpm add vunor @atscript/db-client
pnpm add @uniqu/core   # with @atscript/ui-table / @atscript/vue-table
pnpm add -D unocss unplugin-atscript unplugin-vue-components @atscript/typescript
```

### Ecosystem versions

The packages peer on the ecosystem release they were built against. The ranges published by 0.1.214:

| Peer                                                                                      | Range      |
| ----------------------------------------------------------------------------------------- | ---------- |
| `@atscript/core`, `@atscript/typescript` (and `unplugin-atscript`)                        | `^0.2.38`  |
| `@atscript/db`, `@atscript/db-client`, `@atscript/moost-db`                               | `^0.1.217` |
| `@uniqu/core` (`@atscript/ui-table`, `@atscript/vue-table`, `@atscript/moost-ui-presets`) | `^0.4.2`   |
| `moost`, `@moostjs/event-http`, `@moostjs/event-wf` (server packages)                     | `^0.7.16`  |
| `@wooksjs/event-core`, `@wooksjs/event-wf` (`@atscript/moost-wf`)                         | `^0.8.11`  |
| `vunor` (`@atscript/ui-styles`)                                                           | `^0.5.4`   |

The packages whose classes and types pass between your app and atscript-ui
are peers, so the app and the packages share one copy: `@atscript/db-client`
(a client, a `ClientFactory`, the meta store; since 0.1.205 for
`@atscript/ui`) and `@uniqu/core` (the query and filter types of
`@atscript/ui-table` and `@atscript/vue-table`; since 0.1.205). pnpm and npm
7+ install a missing peer for you. The internal helpers are ordinary
dependencies, installed and upgraded with the package that needs them:
`@atscript/ui-fns` (of `@atscript/vue-form` and `@atscript/vue-aooth`) and
`@uniqu/url` (of `@atscript/ui-table`). Keep
`@atscript/ui-fns` in your own dependencies only when you import it
(`installDynamicResolver()`, `@atscript/ui-fns/plugin`), and then on the same
version as `@atscript/vue-form`. `@atscript/vue-form` lists
`@atscript/typescript` as a peer, the package your generated `.as` types come
from.

When upgrading from 0.1.213 or earlier (to 0.1.214):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.217 and `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.38 (see [Ecosystem versions](#ecosystem-versions)): the value-help checks below read a field's annotations through them. Update the Atscript VS Code extension to 0.2.38 too, as it bundles `@atscript/core`. An older one ignores the core option these checks use to leave out a field's type and chain layer, so the editor, unlike the command line, counts a binding a field only gets through its type or a chain reference: there, a fill, column or label on such a field misses the "needs a binding" error, and the stale-text warning can show for it.
- Fixed: the warning that a `@ui.valueLabel` text goes stale after a pick reads what every mutating `annotate` block gives the field, wherever the label is written, as the runtime does. A fill in another block than the label's now counts (no warning). A later block whose fills replace the one that wrote the text now warns, and so does a field that only a block binds, when no pick fills its text. See [Keep the text current](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel).
- Fixed: the "values may repeat in the picker" warning counts a `@ui.valueHelp.column`, a write-back `@ui.valueHelp.fill` and a `@ui.form.type` / `@ui.type` that a mutating `annotate` block or the field's type gives it. A key member a block shows as a column, or writes back from the picked row, no longer draws the warning; a block or type that makes the field a `select` or `radio` now draws it. A binding a later block replaces or resets gets no warning (no picker shows it), and a nested `annotate` entry (`addr.city`) counts its own columns. See [Columns tell rows apart](/forms/references#columns-tell-rows-apart).
- Fixed: `@ui.valueHelp.fill`, `@ui.valueHelp.column` and `@ui.valueHelp.label` on a field that a mutating `annotate` block binds (with no binding where they are written) no longer fail with "needs a binding of this field's own". They take the block's binding and are checked against its dictionary, so a wrong dictionary field is reported instead — once, where it is written (before, a wrong column or fill was also reported on the block's `@ui.valueHelp`). The editor completes, hovers and jumps to that dictionary's fields (for a block in another file, only when the annotation's own file imports the dictionary too). A binding the field only gets through its type or a chain reference still takes none. A binding's dictionary is resolved in the file the binding is written in, so a fill, column or label in another file is checked against that dictionary (before, a fill in a block whose file does not import the field's dictionary went unchecked). See [A pick fills other fields](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill).
- Fixed: `AsFieldShell` mounted on its own without `displayText` no longer makes Vue warn `Missing required prop: "displayText"` in development. The shell never reads it, so it is optional on the shell, as `statusId` is; `TAsComponentProps`, the props a control gets, still requires it. See [`AsFieldShell` slots](/api/vue-form#asfieldshell-slots).

When upgrading from 0.1.212 or earlier (to 0.1.213):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.216, `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.37, and the server packages `moost` / `@moostjs/*` 0.7.16 and `@wooksjs/*` 0.8.11 (see [Ecosystem versions](#ecosystem-versions)).
- Fixed: two value-help warnings now count what a mutating `annotate` block gives a field, as the runtime does. The warning that a `@ui.valueLabel` text goes stale after a pick sees a block's `@meta.readonly` (no warning). For a `@ui.valueLabel` written on the field itself, it also sees a block's `@ui.valueHelp.fill` (the text is filled), and a block's fills replace the field's own, so a text that only the replaced fills wrote now warns. A fill target that a block makes `@db.compute`, `@db.compute.host` or `@db.column.derived` now gets the warning that a pick never writes it. See [Keep the text current](/forms/references#a-code-with-a-text-of-the-row-ui-valuelabel) and [A pick fills other fields](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill).

When upgrading from 0.1.211 or earlier (to 0.1.212):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.215, `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.36, and the server packages `moost` / `@moostjs/*` 0.7.15 and `@wooksjs/*` 0.8.10 (see [Ecosystem versions](#ecosystem-versions)). Those releases are faster; nothing in their API changed.
- Fixed: a `@meta.readonly` field with a value help and a `@ui.valueLabel` no longer gets the warning that its text goes stale after a pick: such a field is never picked. See [Keep the text current](/forms/references).

When upgrading from 0.1.210 or earlier (to 0.1.211):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.214 and `@uniqu/core` / `@uniqu/url` 0.4.1 (see [Ecosystem versions](#ecosystem-versions)): aggregate rows that may read no row are typed `| null`.
- New: text dates get date inputs. A form shows a `string.date` field as a date input (field type `date`) and a `string.isoDate` field as a date-and-time input (`datetime`), as it shows a `number.timestamp`; a table shows such a column as a formatted date (cell type `date` / `datetime`) instead of its raw text. A declared `@ui.form.type`, `@ui.table.type` or `@ui.type` still wins: declare `'text'` to keep a text box — for a `string.date` whose own `@expect.pattern` takes a format other than `YYYY-MM-DD`, for instance. Filters are unchanged (they were already date filters). See [Atscript primitive → field type](/forms/field-types#atscript-primitive-field-type).
- Fixed: a date picked for a text field commits what the field's stored type takes, whatever the input: the ISO instant for a `string.isoDate` (`2026-12-04T08:30:00.000Z` for 09:30 in UTC+1) — it committed the input's zone-less text (`2026-12-04T09:30`), which `string.isoDate` refuses — and the day (`YYYY-MM-DD`) for a `string.date`, also under a `@ui.form.type` naming another input; a `T | null` of one too (an unset `string.date | null` committed epoch milliseconds). The moment is kept; an offset the stored value had comes back as `Z`. A plain `string` still gets the input's own text. See [`useAsDate`](/api/vue-form#useasdate-options).
- Fixed: change tracking compared a `decimal` or `long` value by its text. The decimal input pads to the column's scale (`"36.00"`) while a re-read row holds the back end's own text (`"36"`), so a field saved and folded back in with `rebaseOnto` stayed "Changed", and retyping the value it showed marked it changed and put it in the next patch. The form's diff (`buildFormDiff`: the changes, the patch, `isDirty`, the per-field marks) and `buildFormRebase`'s conflict check now compare such values by value, at any depth (nested objects, array rows, a keyed row's `$update`, a `uniqueItems` array's `$insert` / `$remove`); text and every other type stay strict. `deepEqual` takes the type as an optional third argument (`deepEqual(a, b, type?)`). See [Change tracking](/forms/change-tracking) and [`deepEqual`](/api/ui#deepequal-a-b-type).
- Fixed: an item added to an array of a union keeps the variant the user added. Its new value may not show it — an object whose date or picker starts unset (`{}`, since 0.1.209), a tuple of unset dates — so the row rendered the first variant instead. The same holds for a variant switched to.
- Fixed: a `T | null` table column (`number.timestamp | null`, `string.date | null`, `number | null`, …) takes its value's cell type (`datetime`, `date`, `number`, …). It got the type `union`, so a nullable timestamp showed raw epoch milliseconds and a nullable date its raw text. A column of a literal union keeps its `enum` / `boolean` type.
- Changed: a string the form shows as a date or time input starts unset in a new form (`createFormData`), as such a number does since 0.1.209; a required nullable one (`string.date | null`) starts `null`. It started at `""`, which the input shows as no date: a required `string.date` failed as "Invalid date format." instead of `REQUIRED`, and a plain `string` with `@ui.form.type 'date'` passed and was sent empty. Emptied, a required `string.date` / `string.isoDate` holds `null` (was `""`): refused as `REQUIRED` either way. See [`createFormData`](/api/ui#createformdata-type-resolver).

- Changed: an error of a hidden field (`@ui.form.hidden` / `@ui.form.fn.hidden`, its own or an enclosing field's) shows in the form's banner as `<label>: <message>`. The form's validator judges a hidden field as the server does, so a hidden required field left empty still refuses the submit — but its error is no longer invisible. Every source counts: the submit, live validation (the field's own rule now runs while it is hidden; the rules a control registers through `useAsField` still never do, as since 0.1.210), and a server error at the field's path or below it, rendered or not. New: `hiddenErrors` (`TAsHiddenError[]`: `{ path, label, message }`) on `useAsForm()` and in the `<AsForm>` slot props. The `form.error` slot now also renders when only hidden fields err, with `message` `undefined`: a custom banner should read `hiddenErrors` too. The stock banner's `.as-form-error-message` is now a `<div>` holding a `<ul class="as-form-error-list">` (new `@atscript/ui-styles` shortcut). A fresh `errors` object re-arms a dismissed banner. See [Errors of hidden fields](/forms/validation#errors-of-hidden-fields).
- Fixed: the fields inside a section the server owns — a `@db.writable.update` object on a create form, a `/meta` read-only object, any derived object, array, tuple or union — are `derived` themselves (`FormFieldDef.derived`): never validated, never marked required. Before, after a failed submit they showed live errors on read-only inputs nobody could fix.
- Fixed: a date or time input at a tuple position starts unset in a new record (`createFormData`): a required `[number.timestamp, number.timestamp]` starts `[undefined, undefined]` (a required `T | null` position starts `null`) and is refused until both are picked. It started `[0, 0]` — 1 January 1970, shown empty, yet valid and sent. The tuple keeps its length; other positions keep their value. See [`createFormData`](/api/ui#createformdata-type-resolver).
- New: `fieldsAlongPath(def, path, data)` in `@atscript/ui` — the fields along a data path, outermost first.

When upgrading from 0.1.209 or earlier (to 0.1.210):

- Fixed: since 0.1.208 a rule a control registers through `useAsField` ran while its field was hidden (`@ui.form.hidden` / `@ui.form.fn.hidden`, its own or an enclosing field's) and refused the submit with a message nobody could see: a consent group (`AsConsentArray`) hidden once its decision was recorded blocked the form. A hidden field's rules never run now; the form's validator still judges its value, as before. See [`useAsField`](/api/vue-form#useasfield-opts).

When upgrading from 0.1.208 or earlier (to 0.1.209):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.213, `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.35 and `@uniqu/core` 0.4.0 (see [Ecosystem versions](#ecosystem-versions)).
- New: a form per write mode — a field written in one kind of write only (`@db.writable.create` / `@db.writable.update`, `@atscript/db` 0.1.213) is [`derived`](/api/ui#formfielddef) (read-only, never validated or sent) in the form whose write may not set it: a `@db.writable.update` field in a create form (a form built without `mode`, workflow and action input forms included), a `@db.writable.create` field in an edit form (`createFormDef(type, { mode: "edit" })`), an object field with the flag as one read-only section; a new record (`createFormData`) starts without the update-only fields. Compiled and served (`/meta`) types alike. See [A form per write mode](/api/ui#a-form-per-write-mode).
- Changed: a required field left empty — `undefined`, or `null` its type refuses — fails with code `REQUIRED` ("Must not be empty", or its `@expect.message`) for every input kind, as a picker left unpicked already did; a number, date, selection or other field reported its type error ("Expected number, got undefined", code `TYPE`, `UNION`, …). A translator keyed on those codes for an empty field now gets `REQUIRED`. The verdict, and so the required marker, is unchanged. See [A required field left empty](/forms/validation#a-required-field-left-empty).
- Changed: a number the form shows as a date or time input — `number.timestamp`, or a number with `@ui.form.type` (or `@ui.type`) `'date'`, `'datetime'` or `'time'` — starts unset in a new form (`createFormData`: what `createAsFormDef` seeds, `reset()`, an added object row, a workflow or action input form), as a `decimal` or `long` does; a required nullable one (`number.timestamp | null`) starts `null`. It started at `0`, the epoch instant, which the input shows as no date (since 0.1.208): a required one, marked `*`, looked empty yet passed validation, and a submit sent 1 January 1970. Now it is refused until a date is picked; a `@meta.default` or `@ui.form.fn.value` still applies, and one with a `@db.default*` stays unset (the database fills it). A plain `number` / `number | null` still starts at `0`. An added array item, tuple position or union variant of one starts unset too, except where only the value shows what was added (`createFormData`'s new `added` option). See [`createFormData`](/api/ui#createformdata-type-resolver).
- Fixed: a form outside any table warned `[Vue warn]: injection "__as_table" not found` in a development build — its picker dialog (`AsRefPicker`) asked for the table around it, and `useTableContextOptional()` read the table context without a default. It returns `undefined` there without a warning. So does `useAsField` outside a form, which warned for each of the form's keys.
- Fixed (docs): an action's dialog chips and a prompt's `$1` show a row's FULL key with its label, arranged as every other display arranges a [`@ui.dict.label`](/forms/references#a-code-with-its-text-ui-dict-label) — `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)` under the default `textKey`; the 0.1.208 notes showed a shortened key (`Dune (3f2a…)`), which it never was. For the label alone, declare `@ui.dict.label 'text'` on the label field.

When upgrading from 0.1.207 or earlier (to 0.1.208):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.212 and `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.34 (see [Ecosystem versions](#ecosystem-versions)).
- Fixed: the dictionary-text lookup (0.1.207) sent no `$limit`, so the service's default page size applied and a service that caps `$top` lower refused it — codes showed alone, and over OData a refused lookup could fail its whole `$batch`. It now asks for at most 50 codes per request with `$limit` set to twice its codes (at most 100 rows). See [A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).
- Fixed: a table cell of a nested amount with `@db.amount.currency.ref` (or `@db.unit.ref`) read the currency from the row's top level — `price.amount` showed `row.currency`, not `row.price.currency`. It reads the field next to the amount, as a form field always did.
- Fixed: hiding the column of an amount's `.ref` sibling (`price.currency`) dropped it from the query's `$select`, and the amount lost its currency (`12.5000`, not `$12.50`). A column fetches the currency / unit `.ref` siblings its cell reads, as it does its `@ui.valueLabel` text: `createTableDef` adds them to `ColumnDef.selectWith`.
- Changed: a money cell caps the currency's fraction digits at the column's declared scale (`@db.column.precision`'s second argument), as a form field always did: a `USD` column of scale `0` shows `$12` (was `$12.00`), a `KWD` column of scale `2` two digits (was three). A digit the amount holds past the currency's still shows (`$0.1234` in a `USD` column of scale `4`). See [`AsCellNumber`](/tables/cells#ascellnumber).
- Changed: `formatDecimalForDisplay` with a `currency` and a `scale` pads to the scale and no longer cuts further digits — money is never cut, as without a scale (the table cell's rule). Without a currency, `scale` still cuts.
- New: `resolveMeasurement(info, path, read, locale?)` and the `Measurement` type in `@atscript/ui` — the currency, unit and scale of a measured number, the one rule of form fields and table cells. See [@atscript/ui — Misc utilities](/api/ui#misc-utilities).
- Fixed (data loss): a money input cut the digits its amount held past the currency's — a `USD` field of scale `4` (or with no `@db.column.precision`) showed `0.1234` as `0.12`, and any edit stored `1.12`. A form input shows and edits a stored value with all its digits, up to the storage scale when one is declared (as a table cell shows it); a new value still pads to the currency's digits. A switch to a currency with fewer digits on an existing amount still re-rounds it to them; a record loaded after mount — its amount and currency arriving together — was re-rounded to its currency's digits too and showed as modified: it keeps its amount now. See [Precision and scale](/forms/locale#precision-and-scale).
- Fixed: a field with only `@db.column.precision` handed its control `scale: undefined`; it gets the storage scale, as `TAsComponentProps.scale` states.
- Fixed: the inline filter field showed a filter saved with a value's string form (`"true"`, `"2"` from an old URL or preset) as not picked, and typing the value added a second chip; the filter dialog already read it as the typed value. New: `pickedValues(column, conditions)` and `pickedConditions(values)` in `@atscript/ui-table`, the one reader and writer of both. See [Condition helpers](/api/ui-table#condition-helpers).
- Fixed: `useAsTuple`'s `clear` / `fillMissing` and `useAsUnion`'s `changeVariant` ignored a disabled or read-only state, the field's own or an enclosing field's — a custom tuple or union renderer could change a locked value; `useAsOptionalField`'s `toggle` (the `onToggleOptional` prop a control gets) switched a field inside a locked one on or off. They do nothing while locked, like `useAsArray`; a locked required tuple is padded when its lock lifts, not on mount (the stock `AsTuple` and `AsUnion` already disabled their controls).
- Fixed: a date-only text showed the day before west of UTC — `2026-10-05` (a `string.date`) read as midnight UTC, then shown on the local clock (form date inputs) or in the cell time zone (table cells). A calendar date (any `string.date` shape) now shows the same day in every time zone, everywhere; the zone applies only to a value with a time — the rule of `toDate` (below). `DD-MM-YYYY` is read day first (`05-10-2026` was May 10). A day picked in a form date input over a number field is now stored as its local midnight (was midnight UTC), so it reads back as that day; a number already stored as midnight UTC is a value with a time and still shows on the local clock — the day before west of UTC.
- Fixed: a date-only text naming a day that does not exist showed as another day — `2026-02-30` and `30 February 2026` as 2 March. It is no date now (an empty cell and date input).
- Changed: the epoch instant (`0`, an unset numeric timestamp) is no date in a form date input too — it showed 1 January 1970; a table cell already showed it empty. The calendar date `1970-01-01` (a date-only text) is a date in a table cell too — it showed empty.
- Changed: `cellDate` (`@atscript/ui-table`) reads through `toDate`: a date-only value is midnight UTC of its day (`MM/DD/YYYY` and `D Month YYYY` were local midnight; `DD-MM-YYYY` is day first) — format it in UTC, or read `toDate` for `dateOnly`. See [Cell text](/api/ui-table#cell-text).
- New: `toDate(value)` and the `DateValue` type in `@atscript/ui` — the one reader of a stored date value (a `Date`, epoch milliseconds or date text) behind the form's date inputs and the table's date cells; `dateOnly` marks a calendar date. See [@atscript/ui — Misc utilities](/api/ui#misc-utilities).
- Fixed: a custom row-actions cell written as [Customization](/tables/customization#worked-example-design-system-row-actions) showed called `state.actions.invoke`, which asks nothing — a destructive action ran without its declared confirm and an action with an input form ran with no input. New: `state.actions.trigger(action, opts?)` runs an action the way the stock surfaces do and resolves with its `ActionResult`; `state.actions.href(action, opts?)` is its link. Without `row`, `ids` or `target` a row or rows action acts on the current selection (a select-all-matching one included); a table action ignores a `target`; a new tab never opens on a query target. `<AsRowActions>`, `<AsTableActions>` (its slot's `invoke`) and Enter / double-click run through them. `applyRowsGate` (the toolbar's bulk gate over the loaded selected rows) is exported. See [Custom action triggers](/tables/actions#custom-action-triggers).
- New: `state.actionForm` — the table loads an action's input form (`loading`, `error`, `def`, `data`, `title`, `submitText`, `scope`) and names the rows it runs on (`identifierTexts`); `AsActionFormDialog` and a `controls.actionFormDialog` replacement render it. `createTableState` takes the client's `locale`, as the context does: the form's served texts are merged into the app's while it shows that locale. See [Action form](/api/vue-table#action-form).
- Changed: `createTableState` (so `useTable` and `<AsTableRoot>`) reads the app's UI texts and locale where it is created — call `provideAsLocale` in a component ABOVE the table, not in the one that creates it.
- New: for a table built on `<AsTableRoot>` without the stock renderers — `state` in the root's slot props; `useTableRenderer(opts)` with `ROW_ACTIONS_PATH` / `ROW_ACTIONS_TYPE`: the selection mode, row delete, row-selectable hook and row-actions column a renderer wires, `window: true` for a windowed one; it gives back what it set when it unmounts — one renderer per state. `state.sortableColumns` (the one sortable-column rule of the header and the config dialog); `state.selectAllOffer` (when to offer "Select all N matching"); `state.selectAllState(rows?, indexOf?)` — the header checkbox over the rows `toggleAll(rows?, indexOf?)` acts on, both defaulting to the loaded rows: `<AsTable>` passes its rendered rows, `<AsWindowTable>` calls them without rows and so keeps the memoised count (`loadedEligiblePks`), which never re-runs the `rowSelectable` predicate on a selection change; `state.toggleRow(row, index, mode)`; `state.preset.favoriteIds` / `defaultId` (also on `usePresets`). The `PresetSurface` type now lists `isOwned` and `ready`, which it always had. See [`ReactiveTableState`](/api/vue-table#reactivetablestate) and [`useTableRenderer`](/api/vue-table#usetablerenderer-opts).
- Changed: an action names a targeted row by the label its table declares (`@ui.dict.label` on one of its own fields, with its arrangement) when the loaded row holds a text — `Dune (3f2a9c1e-7b4d-4e2a-9f10-6c8b2d4e1a05)` under the default `textKey`, not the raw key; the key otherwise, as before. One rule, `state.identifierText(id)`, for the action dialog's chips and a prompt's `$1`. The label field is always in the table's `$select`, so a hidden label column keeps it. New: `TableDef.label` in `@atscript/ui`. See [A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).
- Fixed: under a local sort (a sorter on a display column) `<AsTable>` acted on the row LOADED at a position, not the one shown there — a click or checkbox toggled, Space / Enter toggled or fired the main action, a double-click fired it, and the toolbar's row level resolved the wrong row. New: `state.renderedResults`, the page in the order shown, which `getActiveRow()` reads and `<AsTable>` renders.
- New: for a custom filter — `state.valuePickers` (`mode(column)`: which picker a column offers, `decline(info, err)`: the dictionaries this table's server refused, `distinctPager(column)`: the distinct values in the table's scope, one per column, `boundColumn(column)`: a `select` dictionary column with its values as options — `mode` already reads it), `useValueHelpTable(info, opts?)` (the dictionary picker table; `search(text)` for a dropdown, the latest search wins), `useDistinctPicker(column, opts?)` (a dropdown's search of the distinct values, the latest wins) and `useConditionFormat(state, opts?)` (the words of the filter chips; `{ draft: true }` uses only the texts already known, as the filter dialog's chips do). In `@atscript/ui`: `valuePickerMode(column, declined?)`, the order dictionary → options → distinct, and `createDistinctPager(column, opts?)` with the `DistinctPager` / `DistinctPagerOptions` types; `fetchDistinctValues` (internal) is no longer exported. The stock filter field and filter dialog read them. See [Value pickers](/api/vue-table#value-pickers).
- Removed: `TableContext.clientFactory` — read `state.clientFactory` (the context's was the same factory since 0.1.207); `provideTableContext(ctx)` takes a plain `TableContext`.
- Changed: `useTableFilter(column, state)` is the filter dialog's model: `column` may be a getter or ref; `filterType`, `availableConditions` and `defaultCondition` are computed refs; new `picked` (the picked values, while the column has a picker), `pickerMode`, `shortcuts` (the temporal shortcuts) with `applyShortcut`; `clear()` empties the draft only (the applied filter stays) and `apply()` with nothing filled removes the column's filter. It seeds the draft again whenever `column` changes (no `reset()` call needed), and a picker declined while the draft is open turns its picks into conditions. `<AsFilterDialog>` edits it. See [`useTableFilter`](/api/vue-table#usetablefilter-column-state).
- Changed: `mergeFilters` lives in `@atscript/ui` now (`@atscript/ui-table` re-exports it); `stableValueKey` (internal) moved with it. The texts lookup, the value-help search and the distinct values AND their filters with it, as the table's query does. Two clauses on one field go out as they are (`status=a&status=b`) — it wrapped the repeat in `$not: { $not: … }`. See [Misc utilities](/api/ui#misc-utilities).
- Fixed: `mergeFilters` dropped the fields next to a nested `$and` — a `forceFilters` of `{ tenant: "t1", $and: [{ region: "EU" }] }` lost `tenant` once a user filter was AND-ed to it.
- New: `state.cellBindings(row, column, index)` — a cell's `@ui.table.classes` / `styles` / `attr` with the `@ui.table.fn.*` scope, for a custom renderer; `resolveCellComponent(column, ctx?)` — the component the stock renderers render a column's cells with; `resolveComponent(entry, maps)` in `@atscript/ui` — the one order of form fields, union variants and cells. See [Cell bindings](/api/vue-table#cell-bindings).
- Changed: a form field whose `@ui.form.component` names a component the form's `components` lack renders with its type's component, as a table cell does — it showed a "not supplied" placeholder; a development build warns once per name. Fixed: a union's active variant ignored a `@ui.form.component` and a `@ui.form.type` / `@ui.type` on its type (it rendered the stock editor of its structural type). See [Customization](/forms/customization).
- Changed: `DEV` (the dev-build gate for warnings) lives in `@atscript/ui`; `@atscript/ui-table` re-exports it, and `useWfForm`'s dev warnings use it (they read Vite's `import.meta.env.DEV`, so other bundlers never showed them). See [Misc utilities](/api/ui#misc-utilities).
- Changed: the required marker — the `*`, `aria-required` and a control's `required` prop — follows the validator: a field shows it when the value it is left with once the user empties it is one the validator refuses. A required number, date or selection now shows it — in the technical mode too —, as do a required foreign-key or number-key picker, an array with an `@expect.minLength` of 1 or more, and a required union by the variant it shows (`@meta.required note: string | null` showing its text input); plain required text, which takes `""`, and a `@ui.valueHelp` binding on a plain string field, which empties to a valid `""`, do not. Before, a required field showed it for `@meta.required` alone. An optional field is never marked in the technical mode or on a create form: an optional `@meta.required` field had no `*` but `aria-required="true"` — now neither there, and both on a business edit form. A checkbox's input carries `aria-required` too. New: `isFieldRequired(field, opts?)` in `@atscript/ui` (re-exported by `@atscript/vue-form`), the one rule (`opts.variant`: a union's shown variant). See [The required marker](/forms/validation#the-required-marker).
- Changed: `emptiedValue` of a required boolean is `false`, an unchecked box (was `null`). See [`emptiedValue`](/api/ui#emptiedvalue-field-opts).
- New: `FormFieldDef.component` — the `@ui.form.component` name, read once while the def is built; `<AsField>` and `AsUnion` resolve with it, and a renderer of your own passes the field to `resolveComponent(field, maps)`. See [`FormFieldDef`](/api/ui#formfielddef).
- New: `action(name)` in `<AsForm>`'s slot props (and `useAsForm().slotProps`) — fires a declared form action as its button does, with the data a submit would send. See [Slots & the `slotProps` bag](/forms/customization#slots-the-slotprops-bag).
- New: `FormArrayFieldDef.uniqueItems` (`@expect.array.uniqueItems` — its own, or a `T[] | null` field's on its array variant) and `numericItems` (its items are numbers: convert typed text), read once while the def is built — a control reads them from its `field` (a union's array variant included), as `AsMultiSelect`'s free entry does; `EXPECT_ARRAY_UNIQUE_ITEMS` in `@atscript/ui`. See [The contract](/forms/custom-components#the-contract).
- Changed: one builder of the `entry` of `@ui.form.fn.*` fns and `@ui.form.validate` rules — `buildFieldEntry(field, baseScope, path, opts?)` (`@atscript/ui-fns`) takes the field def (it took the prop; `opts` keeps the flags and `modelT`), for `<AsField>`, `useAsFieldScope` and the validator plugin. `entry.field` is the field's path in the form data — `rows.0.qty` in an array row (a fn there got `qty`) —, `entry.name` its last segment, `entry.type` the field def's (a number field's rule got `"text"`), the flags always booleans. A live `@ui.form.validate` rule gets the `entry` a submit gives it (it got `field: ""`): `createFieldValidator`'s context takes the field's `path` (`TValidatorContext.path`), which `<AsField>` passes. New: `isFieldDisabled(prop, scope)` and `isFieldReadonly(field, scope)` in `@atscript/ui` (re-exported by `@atscript/vue-form`), beside `isFieldHidden`. See [`buildFieldEntry`](/api/ui-fns#buildfieldentry-field-basescope-path-opts).
- Fixed: `useAsFieldScope().scopeFor(field, { withEntry: true })` (and `resolveProp` with `withEntry`) gave a `@ui.form.fn.*` fn an `entry` without the `optional`, `disabled` and `hidden` flags `<AsField>` sets, and a server-owned field not read-only. See [`useAsFieldScope`](/forms/custom-components#reading-custom-metadata-useasfieldscope).
- Fixed: a rule a control registers through `useAsField` — `AsConsentArray`'s required consents — showed its message after a submit but did not block it: a submit ran the form's validator alone. It runs the registered rules beside it and is refused when any fails. See [`useAsState`](/api/vue-form#useasstate-options).
- New: `useAsData()`'s `optionalMode` and `edit` — the form's optional mode and whether it edits a stored record, for a field you render without `AsField` (`resolveOptionalMode`, `emptiedValue`, `isFieldRequired`). See [The form's optional mode](/forms/custom-components#useasdata).
- New: `useWfForm`'s `supportsAction(name)` and `dispatchAction(name, data?)` — an action routed as `<AsWfForm>` routes it (a `@wf.action.withData` one sends the data; without `data`, what `<AsForm>`'s own button sends); `<AsWfForm>`'s default slot `form` carries `errors` and `key`; `getDeclaredFormAction(def, id)` in `@atscript/ui`, the declared action they gate and route on, and `formPayload(def, data)`, what a form sends of its normalized data (without the skipped navigation fields and the server-owned ones — [`formPayload`](/api/ui#formpayload-def-data)). Fixed: the custom-shell examples bound `<AsForm @action>` to `wf.action`, which sends a `withData` action without its data — they bind `dispatchAction`. Fixed: `actions.action(name)` without data, from a custom default-slot body, sent a `withData` action with no data — it sends what the form's own button sends. See [`UseWfFormReturn`](/api/vue-wf#usewfformreturn).
- New: `evaluatePasswordPolicies(policies, password, t?)` and `consentRule(consents)` (with the `AsPasswordPolicyResult` type) in `@atscript/vue-aooth` — the rules of `AsPasswordRules` and `AsConsentArray`, for a component of your own. See [Rules for a component of your own](/api/vue-aooth#rules-for-a-component-of-your-own).

When upgrading from 0.1.206 or earlier (to 0.1.207):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.211 and `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.33 (see [Ecosystem versions](#ecosystem-versions)).
- New: a code bound to a dictionary — an FK (`@db.rel.FK`) or a `@ui.valueHelp` binding — shows with the text of its dictionary row when the dictionary declares `@ui.dict.label`: table cells (number cells too), export, filter chips, read-only form fields, a read-only dropdown and the reference field while it is not focused (`Laptops (2)`). The tables guide described this for FK columns; it never worked before. Sorting, filtering and search stay on the code. A text is read only where it shows — an editable input reads none, and the filter dialog's draft chips use only the texts already known: from the dictionary's controller by key, in the binding's `@ui.valueHelp` scope, one request per dictionary for the codes a page (or a scrolled range of rows) brings, cached — the 10 000 most recently read per dictionary — and filled by the pickers' rows; codes show first. A code shows alone when no row holds it, several rows hold it with different texts, its text is empty or the label field is not readable for the caller. A dictionary whose `/meta` fails (403, 404, no network) is asked once per session; a failed lookup shows its codes alone and asks again after 30 s, also in a view that does not render again. Limitations: a dictionary keyed by more than one field gets no lookup, nor does a binding whose filter refers to host values (`targetField = Host.field`) when its key is not the dictionary's single primary key. See [A code with its text](/forms/references#a-code-with-its-text-ui-dict-label).
- Changed: a table or form now reads the `/meta` of each dictionary whose codes it shows (once per session) to learn whether it declares a label; with a label, one lookup request per dictionary per page follows. A dictionary that already had `@ui.dict.label` now labels the codes everywhere — `@ui.dict.label 'text'` shows the text alone, `'keyText'` `2 (Laptops)`; a field's own `@ui.valueLabel` sibling still wins where its row is at hand.
- New: `@ui.dict.label` takes an optional arrangement (`textKey` default, `keyText`, `text`), and `@ui.valueHelp.label 'field', 'arrangement'?` names another field of the dictionary as one binding's label — also the text its pickers show for each row. The compiler checks both; the editor completes the field. See [Another field as the label](/forms/references#another-field-as-the-label-ui-valuehelp-label).
- Changed (breaking): custom controls get `displayText: () => string` instead of the `valueLabel` prop (since 0.1.190) — the field's value as a read-only field shows it: its own option's label, `Yes` / `No`, a code with its text, else the value as text. Replace `props.valueLabel ?? value` with `props.displayText()`, and call it where the text shows. The read-only select, checkbox and text inputs show it; a read-only number input showing words becomes a text input. A read-only select that lists its dictionary shows `Berlin (BER)` like a table cell; without `@ui.dict.label` it shows the code alone (`BER`) — before, the option text (`Berlin`). Declare `@ui.dict.label` on the dictionary to keep a text. See [A value as text](/forms/custom-components#useasdata).
- Removed (breaking): `labelIsFkValue` from `useAsValueHelp`'s return (it was unused) — compare `resolved.value.labelField` with `info.targetField` if you need it. See [`useAsValueHelp`](/api/vue-form#useasvaluehelp-options).
- New (headless): the table state's `valueText(column, value, { peek }?)`, `loadValueTexts(columns, rows)`, `textOptions` (the options the cells, the chips and the export word values with), `cellText(row, column)` and `cellItems(row, column)`, also on `<AsTableRoot>`'s slot, `state.clientFactory`, and `useCellText()` → `{ cellText, cellItems }` for a custom cell; a form's `TFormState.displayText` and `useAsData().displayText(field, value, options?)` — the `<AsForm>` slot props' and `useAsForm`'s `displayText` are the same, the field's `@ui.valueLabel` sibling read from the data; `useValueHelpTexts(clientFactory?)` in `@atscript/vue-form` (and its `/locale` subpath). In `@atscript/ui`: `displayValue` and `codeOf` (the words a value shows as), `valueHelpSource`, `valueHelpColumns`, `valueHelpRowText`, `valueHelpDropdown`, `listsDictionary`, `valueHelpText` (`ValueHelpTextOptions`), `loadValueHelpTexts`, `onValueHelpTexts`, `ValueText` and `valueHelpKey`. See [value texts](/api/vue-table#value-texts), [value-help texts](/api/ui#value-help-texts) and [`displayValue`](/api/ui#displayvalue-holder-value-opts-codeof-value).
- New: `formatCellText(column, row, opts?)`, `formatCellItems(column, row, opts?)` and `cellDate` in `@atscript/ui-table` — the one text of the stock cells: option labels, `Yes` / `No`, a code with its text, money / scale / unit and dates in the cell locale and the table's zone. `<AsTableCellValue>`, `<AsCellNumber>`, `<AsCellDate>` and `<AsCellUnion>` write it, from the table state (`useCellText()`) — without a table context (a bare `<AsTableBase>`) the same text, without dictionary texts; the chips of `<AsCellArray>` and `<AsCellUnion>` are `formatCellItems`'s (array items now get dictionary texts too, and the union cell's chips option labels). See [Cell text](/api/ui-table#cell-text).
- Changed: a boolean reads `Yes` / `No` in any column — cells, chips and export; before, only in a boolean column.
- Removed (breaking): `formatCellValue` from `@atscript/vue-table` — use `formatCellText(column, row, { t })` (re-exported by `@atscript/vue-table`) or, in a cell, `useCellText().cellText`. `getCellValue` now lives in `@atscript/ui-table`; `@atscript/vue-table` re-exports it unchanged.
- Changed (breaking): `resolveExportValue(column, row, opts?)` (`@atscript/ui-table`) takes the column, the row and the cells' options (`CellTextOptions`: a table's `state.textOptions` — the app's UI texts, the dictionary texts); it was `(value, column?, row?)`. It exports a boolean as its words and an array as its items' words (dictionary texts included); other numbers and strings stay typed. See [Export](/api/ui-table#export).
- Changed: a local-mode table (`<AsTableRoot :rows>`) reads dates in the cell locale's zone and takes its week start from the cell locale's language, like any other table. Before, its date chips and date inputs used the browser's zone while its cells used the cell locale's. `state.timeZone` is the `timeZone` option, else the cell locale's, in every table.
- Changed: the inline filter field of a dictionary column with `@ui.type 'select'` words its chips as the cells do (`Berlin (BER)`), not with the dropdown's option text (`Berlin — Capital`).
- Changed: a dictionary column's inline filter dropdown lists the binding's `@ui.valueHelp.column` fields, like the filter dialog, and fetches only the columns it shows. The rows of both pickers fill the texts of the codes.
- Changed: `TFormState` has a required `displayText` member: a hand-built `TFormState` (a test double) needs one. `useAsState` takes the form's `clientFactory` — default: the nearest `<AsForm :client-factory>`'s, else the app-wide one; `CreateTableStateOptions` and `CreateStaticTableStateOptions` take `clientFactory` (and the static one `timeZone`) — `state.clientFactory`, through which the texts and the filter pickers read.
- Changed (breaking): `provideTableContext(ctx)` takes no `clientFactory`: the context's `clientFactory` is the state's, so the texts and the pickers read through one factory. A custom root passes its factory to `createTableState` / `createStaticTableState` instead.
- Changed: `resolveValueHelp(url, { info })` resolves for a binding, once per entry and label — `ResolvedValueHelp.label` is the declared label (with its arrangement) and `labelField` follows it. A label field counts when the caller can read it: listed in the dictionary's `/meta` `fields` and not write-only. A binding's `@ui.valueHelp.label` the caller cannot read counts as absent, so the dictionary's `@ui.dict.label` applies; an unreadable `@ui.dict.label` gives no label and no longer becomes the picker's row text. `optionLabel` also takes a form field's options. `invalidateValueHelpCache(client?)` (a backend action or a delete runs it) also turns the texts read from the dictionaries stale: a code keeps showing its text until it is read again — once, the mounted views read at once — and the new text replaces it; the labels the bindings resolved stay, and a dictionary whose `/meta` failed is asked again. `resetMetaCache()` drops the texts and the labels.

When upgrading from 0.1.205 or earlier (to 0.1.206):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.210 and `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.32 (see [Ecosystem versions](#ecosystem-versions)).
- Fixed: a create form over a table whose key the database issues (`@meta.id @db.default.uuid ID: string.uuid`, hidden) refused to submit without showing why: the key started at `""`, which failed "Invalid UUID format". The form now leaves it out and the database issues the key.
- Changed: on a create form every field the database fills when an insert leaves it out — any `@db.default*` (`@db.default <value>`, `.uuid`, `.increment`, `.now`, `.store`) — is an optional field, declared optional or not, over compiled and served (`/meta`) types alike: a new form, `reset()` and an added object row leave it unset unless it has a `@meta.default` / `@ui.form.fn.value`, an emptied one is unset again, a value is validated only when the field holds one, and a create leaves it out so the database default applies. Before, such a field started with its type's value and the form sent it: `0` for an auto-increment key or a `@db.default.now` timestamp, `""` for a `@db.default 'x'` string, a select's first option. A select now starts on its empty option and a checkbox unchecked — give the field a `@meta.default` to show (and send) the default. Its `FormFieldDef.prop` is a view of the type's prop with `optional: true`. Edit forms (`mode: "edit"`) are unchanged; an edit form's `reset()` leaves the field unset too. See [Fields the database fills](/forms/validation#fields-the-database-fills).
- Changed: the × of a reference with a `@db.default*` of its own leaves it unset on a create form, so the database fills it (before, the emptied value failed as required until the user picked again). See [References — in a new form](/forms/references#in-a-new-form).

When upgrading from 0.1.204 or earlier (to 0.1.205):

- Changed (breaking): the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.209, `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.31, `@uniqu/core` / `@uniqu/url` 0.3.0 and `vunor` 0.5.3 (see [Ecosystem versions](#ecosystem-versions)). Upgrade the server and the client together: an older atscript runtime cannot validate a served `long` field, and a server before 0.1.209 serves no `readOnly`.
- Changed: `@atscript/db-client` is now a peer of `@atscript/ui` (it was a dependency), and `@uniqu/core` a peer of `@atscript/ui-table` and `@atscript/vue-table`. Their classes and types pass between your app and the packages, so there must be one copy: with a second one (the app on a newer `@atscript/db-client` than the one the package pinned) the app's type check failed with "Types have separate declarations of a private property". Install them in your app — pnpm and npm 7+ install a missing peer for you, so for most apps nothing changes.
- Changed (breaking): `/meta` marks the fields a write never stores with `fields[path].readOnly` (`@atscript/db` 0.1.209: `@db.column.derived`, `@db.compute`, `@db.compute.host` and a writable view's own fields; a permission layer may mark more), and the served type no longer carries an injected `@meta.readonly` on a writable view's own fields. `createFormDef(type, { metaFields: meta.fields })` reads `readOnly`: such a field is `derived` — read-only, never required, never validated, never sent (create, update or patch) and left out of change tracking — unless the form writes it itself (a pick's fill target, a `@ui.form.fn.value` or `@ui.form.fn.readonly` field): then it is sent and the server drops the key. `metaFields` entries no longer read `computed`, and `FormFieldDef.servedReadonly` is removed with its `buildFormDiff` exception. `AsForm`'s `submit` data and an action's data now leave out every `derived` field — computed fields and an edit form's update stamps too — as `buildFormDiff` already did (new [`omitDerivedFields`](/api/ui#omitderivedfields-def-data) for data you send yourself). A `@meta.readonly` your model declares now means one thing, with or without `metaFields`: read-only on screen, but validated (`@meta.required` included) and sent when it changes — before, a top-level one on a form over `/meta` was never required or validated. If the server fills such a field, make it optional, give it a `@db.default*`, or pin it with a permission overlay. See [Fields the server owns](/api/ui#createformdef-type-opts).
- Changed (breaking): an optional scalar field (`name?: T` — text, textarea, password, number, decimal, long, date / time, select, reference, checkbox) renders as a plain input, like a required one: no unset ×, no "Not set" placeholder, no click to edit; a checkbox is never indeterminate (unset reads unchecked, a click writes `true` / `false`, sent on a create form too). Untouched it stays unset, and a create leaves it out. Emptied on a create form it is unset again; on an edit form built with `mode: "edit"` it holds `""` (text whose type accepts it) or `null` (everything else, and text whose type rejects `""`, e.g. an e-mail), so a whole-record update clears it too. A radio group can no longer be emptied. Optional objects, arrays (multiselect, tags), tuples, unions and `T | null` fields are unchanged. To keep the tri-state: `setDefaultOptionalMode("technical")` at startup, `<AsForm optional-mode="technical">`, or `@ui.form.optionalMode 'technical'` on a field. Build every edit form with `mode: "edit"`. See [Optional fields](/forms/validation#optional-fields).
- Changed: custom field components get `optionalMode` and `emptiedValue`: show your own unset control only when `optionalMode === "technical"`, and write `emptiedValue` when your input is emptied. A component that still writes `undefined` works (a create leaves the field out, `getPatch()` sends `null`), but keeps its own × in business forms. See [Custom Components](/forms/custom-components#the-contract).
- Changed: change tracking — a field stored unset that now holds `""` is no change (also in technical forms, e.g. a field switched on and left empty). A stored `""` that is now unset is still a change, sent as `null`. See [Emptied inputs](/forms/validation#emptied-inputs).
- Changed: a cleared pick clears the fields it filled to `null` on an edit form (was `undefined`), so a whole-record update clears them too. See [Clearing filled fields](/forms/references#clearing-filled-fields).
- Fixed: the two-part decimal input empties the field once both of its parts are emptied — before, emptying it left `0.00` (`0.40` while the decimals were kept), so only the unset × could empty an optional decimal.
- New: `FormDef.edit`, `setDefaultOptionalMode` / `getDefaultOptionalMode`, `resolveOptionalMode`, `emptiedValue`, `TOptionalMode` and `UI_FORM_OPTIONAL_MODE` in `@atscript/ui` (all re-exported by `@atscript/vue-form`), the `<AsForm>` `optional-mode` prop (`UseAsFormOptions.optionalMode`) and the `@ui.form.optionalMode` annotation. See [@atscript/ui — Optional fields](/api/ui#optional-fields).
- New: `long` fields (atscript 0.2.31: a signed 64-bit integer, kept as its text in JS). A form renders one as a text input; the value stays a string, and the validator accepts only canonical integer text. Emptied, it holds `null`, never `""`: a required one always, an optional one on a business edit form; an optional one on a create form or in the technical mode is unset again, and the technical click to edit starts it at `"0"`. A table shows the value as served, sorts it by value in memory, and filters it by integer text within the 64-bit range, which stays text in the query (and in a distinct-values search). `ColumnValueKind`, `ValueEncoding` and `NUMERIC_VALUE_KINDS` gained `long`: an exhaustive switch over them needs the case, and a numeric kind's value may be text (`decimal`, `long`). See [Emptied inputs](/forms/validation#emptied-inputs) and [Storage kind](/tables/filtering#storage-kind-valuekind).
- Fixed: a `decimal` or `long` cell (a currency amount included) shows the value from its text, never through a JS number: no digit is rounded (a long above 2^53, a decimal past 15 significant digits), and a decimal keeps the fraction digits it is served with (`"12.50"` from PostgreSQL or MySQL; a currency amount shows at least the currency's digits). A local sort orders them by value, and a CSV export writes negative ones without the formula escape. See [Cells](/tables/cells#ascellnumber).
- Changed: a value-help search of a dictionary without full-text search is typed by its fields: text matching (`$regex`) only on string and whole-number fields, and the exact match on the key only when the text is a value of it — a `decimal` / `long` key gets the typed text, never a rounded number. Text no field can match sends no request (before, the server refused the query).
- New: a loaded `""` on an optional field whose type refuses `""` (an e-mail, a pattern, a number, a date, a selection, a key) becomes the field's emptied value as `<AsForm>` receives the data — `null` on a business edit form, unset on a create form or in the technical mode — before change tracking takes its baseline, so the field is no edit and never blocks a save. See [Optional fields](/forms/validation#optional-fields).
- New in `@atscript/ui`: `coerceNumericText` / `isNumericText` (the typing of numeric filter and search text), `compareExact` (the exact order of decimals and longs) and `normalizeLoadedEmpty`; `sortRowsLocally`'s `exactFields` (`@atscript/ui-table`) and `useAsDate`'s `prop` (`@atscript/vue-form`).
- Fixed: a static `@meta.default` on a `decimal` or `long` field keeps its text — `@meta.default '12.50'` starts a decimal at `"12.50"` (it became `12.5`).
- Changed: with vunor 0.5.2 a shortcut override can clear one variant of a built-in shortcut (`""` at its key) or replace it (`replaceShortcut`), so the change-tracking rail and the required asterisk can be dropped or swapped without `!`. An override that set a variant key to `""` now drops that variant's classes (it had no effect). See [Overriding a built-in shortcut](/styling/shortcuts#overriding-a-built-in-as-shortcut) and [The default marker](/forms/change-tracking#the-default-marker-and-how-to-restyle-it).

When upgrading from 0.1.203 or earlier (to 0.1.204):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.208 and `@atscript/core` / `@atscript/typescript` (and `unplugin-atscript`) 0.2.30 (see [Ecosystem versions](#ecosystem-versions)). Upgrade the server and the client together.
- New: a form over a [writable view](https://db.atscript.dev/http/writable-views)'s type compiled into the client (no `/meta`) treats the view's own join columns and aliases — fields it declares itself, as its computed fields already were — as read-only, never required, never validated and never sent: the view drops them from every write. Before, they stayed editable and the server dropped what the user typed. The fields it inherits from its table and the fields the form writes stay ordinary ones; a form over the served `/meta` type is unchanged. See [`createFormDef`](/api/ui#createformdef-type-opts).
- Fixed: on a touch screen, the hit area of a field's remove / unset × in its label row or a checkbox field's row no longer reaches the field above and takes its input's taps (it did once the `xs` step outgrew about 3.5 times the form's font size: 56 px at 16 px). There it rises at most `1em` above the × and ends about `0.5em` under it, where the field's next row starts — the input, or a checkbox field's description or action link. A section heading's × (object, array, tuple) keeps the area centred on it. See [Tap targets on touch screens](/styling/theme#tap-targets-on-touch-screens).

When upgrading from 0.1.202 or earlier (to 0.1.203):

- Changed: the packages need `@atscript/db`, `@atscript/db-client` and `@atscript/moost-db` 0.1.206 and `vunor` 0.5.1 (see [Ecosystem versions](#ecosystem-versions)). Upgrade the server and the client together.
- Removed: decoration columns. `@atscript/db` 0.1.205 removes `@DbDecorations`, and with it `MetaResponse.decorations` and `FieldMeta.decoration`. Declare the values as `@db.compute.host` fields of a view that extends the table and fill them in the controller's `computeHost` — see [Migrating from `@DbDecorations`](https://db.atscript.dev/http/customization#migrating-from-dbdecorations). The table needs no change: a host-computed field is served in `/meta.type` and in `/meta.fields` as `hostComputed: true` (new `FieldMeta.hostComputed`), and renders as a read-only column with no sort or filter. See [Host-computed columns](/tables/customization#host-computed-columns).
- New: a form treats a view's `@db.compute` and `@db.compute.host` fields as `derived` from the served type alone — read-only, never required, never validated, never sent. With `createFormDef(type, { metaFields: meta.fields })`, a top-level `@meta.readonly` field the form never writes is read-only, never required and never validated too: a [writable view](https://db.atscript.dev/http/writable-views) serves its own fields (join columns, aliases) that way, so a create form may leave them out. An edit form still sends such a field when app code changes it (`FormFieldDef.servedReadonly`): it may be a table's own read-only field, and the view drops its own fields from a write. A read-only field the form writes — a pick's fill target, a `@ui.form.fn.value` field, a `@ui.form.fn.readonly` field — stays a value it validates and sends, and without `metaFields` `@meta.readonly` keeps its plain meaning (a form over a writable view's compiled type leaves the view's join columns editable). Pass `metaFields` to every form over a `/meta` type. See [`createFormDef`](/api/ui#createformdef-type-opts).
- New: the compiler warns about a `@ui.valueHelp.fill` whose target is a `@db.compute` or `@db.compute.host` field, as about a `@db.column.derived` one; the form drops that fill. See [fills](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill).
- Fixed: a read-only value can no longer be changed through the form. An unset disabled or read-only optional field's "Not set" placeholder is inert (no pointer, no hover, not focusable) and its "Add …" button is disabled; a read-only array has no working Add, remove or Clear; a read-only select renders as a read-only text input showing the option's label, and a read-only radio group disables every option but the checked one. See [Behaviour](/forms/annotations#behaviour).
- Changed: an object, array, tuple or union passes its read-only and disabled state to every field inside it — an array's items, an object's members, a union's variant. Before, the items of a disabled or read-only array stayed editable. A nested `<AsForm>` a custom component renders starts unlocked. `useAsArray(field)` takes that state by itself, so a custom array renderer is locked under a disabled or read-only array or parent without passing anything, and its `clear()` now does nothing while locked — see [Custom array renderer](/forms/arrays#custom-array-renderer).
- Changed: `as-dropdown-menu`, `as-ref-content` and `as-multi-select-content` no longer add `layer-1`: vunor 0.5.1's `popup-card` paints it. `as-no-data` / `as-no-data-textarea` show the pointer and the hover swap only while enabled, and `as-object-empty-add` dims when disabled (`disabled-soft`).
- Fixed: an `<AsWindowTable>` whose box does not hold a whole number of rows runs its rows to the bottom edge: under the last whole row it renders one more, cut off by the box, where an empty band up to one row tall stayed before. A click on it acts on it in place; the arrow keys bring it into view; its checkbox is no Tab stop. See [Filling the box](/tables/pagination#filling-the-box).
- Changed: on a touch screen a field's remove / unset × keeps its size (`1.5em`, the default `fingertip.xs`) and takes the taps of the `xs` step through a transparent `::after` (`as-hit-area`), so it no longer makes its label row as tall as an input — labels in one grid row line up again. It no longer follows a custom `fingertip.xs`. A field's input row (`as-field-input-row`) is `relative` and stacks above that area: a tap on the input's edge reaches the input. See [Tap targets on touch screens](/styling/theme#tap-targets-on-touch-screens).
- Changed: an optional reference field shows one × — its own, in the input. The label row has none while the picker shows (it set the value only; the input's × also empties the search and clears what the last pick [filled](/forms/references#clearing-filled-fields)). While the target loads, and when the field shows the plain input instead (its target cannot be reached), the label-row × stays. `AsFieldShell` has a new `hideOptionalClear` prop for a control that unsets the field itself.
- Fixed: a disabled or read-only field shows no unset / remove × — in its label row, as an array item, or in an object's or optional array's heading. Before, a disabled or read-only optional field had a clickable unset ×.
- Fixed: a filter field's dropdown paints its hovered / keyboard-highlighted row `layer-3`, as the other popups paint their items. With vunor 0.5.1+, whose `popup-card` is `layer-1`, the row's `layer-1` was the popup's own colour and the cursor vanished.
- New: with `wfPlugin()` from `@atscript/moost-wf/plugin`, `@ui.form.action` and `@wf.action.withData` naming different ids on one field is a compile error: the field's action link would fire an action its withData never declared. The same id on both is how an action with data gets a link label. See [Workflow actions](/workflows/actions#declaring-actions-on-the-form).
- Fixed: `@WfInput` takes the data of a `@wf.action.withData` action whose field also carries a same-id `@ui.form.action`; `getFormActions` lists that action under `actionsWithData` only, as the client does. Before, the server read the plain action first and refused the data the client sent.

When upgrading from 0.1.200 or earlier (to 0.1.201):

- New: `@ui.table.fill` on a column gives it the spare width of a table wider than its columns, in place of the empty filler column after the last one. Its own width (`@ui.table.width` or the default) is its minimum and the other columns keep theirs; on a narrow container the table scrolls sideways instead of squeezing the columns. Resizing another column moves it by exactly the drag; dragging the fill column wider raises its minimum. `<AsTable>` and `<AsWindowTable>` both honour it. When several visible columns carry it, the first one in display order fills. See [Filling a wide table](/tables/annotations#filling-a-wide-table).
- Fixed: on a touch screen, a sideways drag on the rows of an `<AsWindowTable>` wider than its container scrolls the table sideways; before, only a drag on the header did. Each drag keeps the direction it starts in: up and down moves the rows, sideways scrolls the table.
- Fixed: an `<AsWindowTable>` taller than one block (`:block-size`) loads the rest of its rows and the rows just below them as soon as a query lands — the first one, and every one after a filter, sort or search change. Before, the rows past the first block stayed skeletons until the user scrolled.
- New: with vunor 0.5.0 or later one CSS rule raises atscript-ui's inputs, buttons, menu items and table controls to a 44 px tap target on a touch screen — `@media (pointer: coarse) { html:root { --v-fingertip: 44px; --v-fingertip-half: 22px; --v-fingertip-xs: 44px; --v-fingertip-s: 44px; --v-fingertip-m: 44px } }` (`html:root`, so it outranks vunor's own `:root` defaults whatever order the stylesheets load in). On a mouse nothing changes. See [Tap targets on touch screens](/styling/theme#tap-targets-on-touch-screens).
- Changed: a field's remove / unset ×, an array's Clear button, the union variant picker (`as-variant-trigger`, `as-dropdown-trigger`) and multi-select chips take the `fingertip.xs` step instead of a fixed `1.5em` — the same size with the default ladder; a custom `fingertip.xs` now resizes them. The table checkbox, the column header button and a reference field's × use their `::after` as a transparent hit area (the new `as-hit-area` shortcut in `commonShortcuts`), so an `::after` of your own on those classes conflicts with it.
- Fixed: a long value in a reference field no longer runs under its ×: while the × shows, the input's text stops `fingertip.xs` short of the right edge (it ran up to the default padding).
- Changed: hover paint in the `as-*` shortcuts applies only where the pointer can hover (`@media (hover: hover)`, vunor's `whenHover` keys), so on a touch screen a tapped row, menu item or column header no longer stays highlighted. A mouse sees the same hover as before. A shortcut override that repaints a hover under a plain `"hover:"` key is a separate rule outside that media query: without `!` it now loses to the built-in hover on a mouse, and on a touch screen it sticks after a tap. Write it under the same key the shortcut uses — `[whenHover]`, ``[`${whenHover}not-disabled:`]`` or a `whenCanHover` selector key (from `vunor/theme`); see the table in [Hover keys](/styling/shortcuts#hover-keys).
- Fixed: the table settings dialog's tab list scrolls sideways when its tabs are wider than the dialog; on a phone the Sorters tab was cut off.

When upgrading from 0.1.198 or earlier (to 0.1.199):

- Fixed: a required foreign-key picker whose own `@meta.default` is `''` — one that may stay empty, such as an `@InputForm` action input where `''` means "no source" — failed with "Must not be empty" whenever it held `""`. It takes `""` again; absent and `null` still fail, and so does `""` on a foreign key with any other default. See [References — in a new form](/forms/references#in-a-new-form).

When upgrading from 0.1.197 or earlier (to 0.1.198):

- Changed: a required reference the form renders as a picker — a `@db.rel.FK` field, a reference chain to one, a `@ui.valueHelp` binding — fails with code `REQUIRED` when left unpicked, whatever its key type: absent, or emptied by its × to `null`, or to `""` for a foreign key. The error is "Must not be empty", or the field's `@expect.message`; a `@meta.required` key keeps its own message. Before, it showed the type error ("Expected number, got undefined"), and a foreign key emptied to `""` passed and sent an empty key. A `@ui.valueHelp` binding on a plain string column still takes `""`. Union-typed references, array items, tuple positions and plain inputs validate as before. A reference with a `@db.default*` of its own passes while the form leaves it out (the database fills it on insert); emptied by its ×, it fails until the user picks again. Word a number reference's error with `@expect.message`; a translator that worded these fields' `TYPE` error now gets `REQUIRED`. See [References — in a new form](/forms/references#in-a-new-form).
- Changed: a reference whose `@ui.type` / `@ui.form.type` names anything other than `ref`, `select` or `radio` — another input (`'text'`, `'number'`) or a custom type name — is a plain field for both rules: a new form seeds it `""` / `0` again (0.1.197 left it unset), and it validates as before. A component named with `@ui.form.component` keeps a field a picker.
- Fixed: a form whose def a Vue app holds in `reactive()` or `ref()` (or that `<AsForm>` gets through reactive props) validated the fields the def marks `derived` after all: a computed view column (`metaFields`) left out of a create form failed ("Expected number, got undefined"), and so did an edit form's update stamp loaded as `null`. They pass again, as with a plain def.
- New: `FormFieldDef.picker` marks a field the form renders as a value-help picker. A custom field that validates with `createFieldValidator(prop, { picker: field.picker })` reports the same `REQUIRED` error.

When upgrading from 0.1.196 or earlier (to 0.1.197):

- Changed: a scalar reference field the form renders as a picker — a `@db.rel.FK` field, a reference chain to one, a `@ui.valueHelp` binding — starts unset without a `@meta.default` / `@ui.form.fn.value` default: in a new form (`createAsFormDef`), after `reset()`, in nested objects and in an object row added to an array. Before, it got the value of a plain field of its type — `0` for a number key, `""` for a string key: the picker looked empty, but a submit sent that value, a key no row has. A required one now fails validation on submit until a reference is picked, unless it has a `@db.default*` of its own (the database fills it). An optional reference switched on through "Not set", an array of references and a union-typed reference (`Customer.id | null`) keep the plain value. Give a field a `@meta.default` if the form should start with one, and check code that expected `0` or `""` in a new form. See [References — in a new form](/forms/references#in-a-new-form).

When upgrading from 0.1.195 or earlier (to 0.1.196):

- New: `revert()` discards unsaved edits on a form with change tracking — the fields go back to the baseline (the loaded row, or the last `rebase()` / `rebaseOnto()`), errors cleared, the form clean again. It sits next to `reset()` in the slot props, on the `<AsForm>` template ref (`AsFormExposed`) and on the `useAsForm()` return; a "Discard changes" button no longer re-fetches the row or assigns a copy of it. See [Discard changes](/forms/change-tracking#discard-changes-revert).
- Changed: `reset()` keeps a server error (`errors`) on an object or array field the reset leaves equal — an empty list that stays empty, `null` that becomes unset. It dismissed every such error before, because it compared those values by identity. Values compare as the change tracking does, so a scalar going from `null` to unset counts as unchanged too. The documented rule — a server error is dismissed where the reset changed the value — now holds for every field.
- Fixed: `reset()` no longer leaves an empty `{}` for an optional object without a label of its own (its fields render inline) when the new form has none; the next submit failed on that object's required fields.

When upgrading from 0.1.194 or earlier (to 0.1.195):

- Text meant for screen readers only no longer shows on screen: the running / finished / failed announcement next to `<AsTableActions>`, the selection banner's announcement, the workflow finish screen's redirect announcement, and the descriptions of the filter, config, preset, picker and action-form dialogs. These components used the raw `sr-only` utility, which neither the per-component class lists nor the prebuilt CSS shipped; they now use the new `as-sr-only` shortcut (in `commonShortcuts`), and `as-field-status` extends it. Override `as-sr-only` to restyle all of them. See [Shortcuts](/styling/shortcuts).
- A column without `@ui.table.width` is at least as wide as its header label needs (label length × 8px + 48px, at most 320px), whatever its type: a `pinned` boolean column opens at 96px instead of 64px. A column the user resized keeps its width; a saved `ColumnWidthsMap` entry the user never resized follows the new default.
- The collapsible section's chevron tints on hover (the `group` marker moved from the `as-collapsible-summary` shortcut onto the `<summary>` element), and an own preset's label in the preset manager shows the pointer cursor (`as-preset-dialog-row-label-text-editable`). `group` written inside a shortcut body of your own now gets UnoCSS's unmatched-utility warning: a marker inside a shortcut never reaches the element, so put it on the element.

When upgrading from 0.1.190 or earlier (to 0.1.191):

- A pick writes a `@meta.readonly` fill target, such as the read-only text next to a code, and the compiler no longer warns about one. After a pick the form's patch carries that field like any value the app sets; a backend that computes it ignores or drops it. A `@db.column.derived` target is still skipped. See [fills](/forms/references#a-pick-fills-other-fields-ui-valuehelp-fill).
- A composite-key member listed as a `@ui.valueHelp.column` of the binding satisfies the "values may repeat" rule, so that warning goes away for such bindings; a dropdown keeps it. In the combobox, picking another row with the value the field already holds now writes that row's fills, and the list marks only the row picked (`data-state="checked"`). Each item shows the values of the key members listed as columns next to its key (`7 · FR`), in the `as-ref-item-id` text. See [Columns tell rows apart](/forms/references#columns-tell-rows-apart).

When upgrading from 0.1.189 or earlier (to 0.1.190):

- `getDefaultClientFactory()`, `getMetaEntry().client`, `sharedPresetsClient()` and `useTableContext().client` are typed `ClientLike<T>` (from `@atscript/db-client`, re-exported by `@atscript/ui`): the public members of `Client`, so a factory may return an object that does not extend the class. Code that annotates their result as `Client<T>` writes `ClientLike<T>`. Nothing changes at run time.
- `RelationInfo.direction` (`/meta` `relations[]`) gains `"store"` (`@db.rel.store`, `@atscript/db` 0.1.196+): a relation without a foreign key, to-one or to-many by `isArray`. Code that switches over `direction` adds a branch. Forms leave a store navigation out like any other, and `@ui.valueHelp` on one is a compile error.
- A reference pick validates the field, marks it touched and emits `change` at once, not on the next blur. See [references](/forms/references).
- `ValueHelpSearchOptions.select` adds fields to the ones a value-help search always reads, instead of replacing them. Pass only the extra fields you need.
- `as-ref-root` is a flex row (the input, then the `trailing` slot) instead of a block. Check style overrides that set `display` on it or on `as-ref-anchor`.
- `buildQuery({ columnPaths })` and the export read the `selectWith` fields of the `columnPaths` columns, not of the visible ones.
- A `select` / `radio` field with `@ui.valueHelp` and no options of its own lists the dictionary's values. It used to render an empty select.

When upgrading from 0.1.181 or earlier (to 0.1.182 — all additive, except the field-row note):

- `submit()` returns its outcome next to the `@submit` / `@error` it emits: `{ ok: true, data }` or `{ ok: false, errors }` — on an `<AsForm>` template ref, in the slot props and as `useAsForm().onSubmit()`. See [The outcome of `submit()`](/forms/validation#the-outcome-of-submit).
- Type an `<AsForm>` template ref with `AsFormExposed<typeof formData>` (`InstanceType<typeof AsForm>` does not compile: `<AsForm>` is generic). The `@error` payload is exported as `TAsFormError`, the submit outcome as `TAsFormSubmitResult`.
- `useAsForm({ types })` is optional: a form root that renders its own inputs leaves it out.
- With the UnoCSS preset, a flex utility (`flex-none`, `flex-auto`, …) on the direct child of a field row — a custom control's root, or a bare `<input>` / `<select>` / `<textarea>` — now wins over the row's fill (see below). Such a class used to have no effect there, so check controls that carry one. (With the [pre-built CSS](/styling/prebuilt-css) the outcome depends on the order in which your own CSS loads.)

When upgrading from 0.1.163 or earlier:

- Since 0.1.164 a lone root element in a field row (the default slot of `AsFieldShell`) fills the row (`flex: 1 1 0%; min-width: 0`); before, it kept its content width. To keep a control at its content width (a segmented switch, a toggle), put a flex utility on its root: `class="flex-none"` (with the UnoCSS preset, since 0.1.182). A min-width utility only sets how far the control may shrink. On 0.1.164 – 0.1.181 only an important utility (`!flex-none`) or a wrapper element around the control keeps it at content width.

When upgrading from 0.1.160 or earlier:

- Rebuild every package that ships generated `.as` code: modules generated by atscript 0.1.110 or earlier don't load with atscript 0.2.
- A numeric cookie `maxAge` is now in seconds (wooks 0.8) — drop any `* 1000` in workflow steps that set cookies.
- Workflow triggers: `allow` fails closed and is checked on resume too, and trigger refusals are `HttpError`s with a `code`. See [Server Authoring → App wiring](/workflows/server-authoring#app-wiring).

## Vite configuration

The Vite config has four moving pieces:

1. **`unplugin-atscript/vite`** — compiles `.as` files (`.as.d.ts` + `.as.js`).
2. **`unocss/vite`** — runs the atscript-ui UnoCSS preset.
3. **`@vitejs/plugin-vue`** — the usual Vue plugin.
4. **`unplugin-vue-components/vite`** with `AsResolver()` — auto-imports `<AsForm>`, `<AsTable>`, etc.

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

::: warning SSR + native deps
If you SSR a moost-db / moost-wf server with native database drivers, mark them external. Example:

```ts
ssr: {
  external: ["@atscript/db", "@atscript/db-sqlite", "better-sqlite3"];
}
```

:::

## UnoCSS configuration

`asPresetVunor()` returns a `Preset[]` you pass straight to `presets:`. **Do not wrap it in a second array** — UnoCSS will flatten silently and you'll get inconsistent class output.

```ts
// uno.config.ts
import { defineConfig } from "unocss";
import { allShortcuts, asPresetVunor } from "@atscript/ui-styles";
import { vunorShortcuts } from "vunor/theme";

export default defineConfig({
  content: {
    filesystem: ["src/**/*.{vue,ts,tsx}"],
  },
  presets: asPresetVunor({
    // The full vunor presetVunor() theme is accepted flat here. Omitted
    // fields fall back to atscript-ui's baked defaults. See
    // /styling/theme for the full option list.
    baseRadius: "8px",
    palette: { colors: { primary: "#a855f7" } }, // keeps grey/neutral/error defaults
    // fingertip: { m: "36px" },
    // Drop classes for defaults you've swapped out (post-match exclusion)
    excludeComponents: ["as-filter-dialog"],
    // Override one of the baked icons by name
    iconOverrides: {
      search: '<svg viewBox="0 0 24 24"><path d="..." fill="currentColor"/></svg>',
    },
  }),
  shortcuts: [vunorShortcuts(allShortcuts)],
});
```

What the preset does:

- Registers the vunor shortcuts engine atscript-ui depends on internally (scopes, layers, surfaces, `c8-*` clickables, `i8-*` inputs, fingertip-\* heights, spacing tokens `$xxs..$xxl`).
- Registers the `as-*` shortcut tree from `@atscript/ui-styles` (every component's styles live here, not in `.vue` templates).
- Registers a custom extractor that scans your sources for `<AsForm>`-style tags, imports from `@atscript/vue-form` / `vue-table` / `vue-wf` / `vue-aooth`, and `createDefaultTypes()`-style calls, and pulls in the matching pre-computed class lists. **You don't have to add `node_modules` to `content.filesystem`.**
- Bakes in an icon set under the `as` collection (`i-as-search`, `i-as-close`, `i-as-loading`, …).

For theme tuning, per-component safelist control, and pre-built CSS see [Styling](/styling/).

## `AsResolver` — auto-imports

`AsResolver()` from `@atscript/ui-styles/vite` plugs into `unplugin-vue-components` and routes every Tier-1 atscript-ui component to its per-component subpath.

```ts
import Components from "unplugin-vue-components/vite";
import { AsResolver } from "@atscript/ui-styles/vite";

Components({ resolvers: [AsResolver()] });
```

What auto-resolves:

| Auto-imported (Tier 1)                                                                                                                               | NOT auto-imported (Tier 2)                                                                        |
| ---------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `<AsForm>` `<AsField>` `<AsIterator>` `<AsTable>` `<AsTableRoot>` `<AsWindowTable>` `<AsTableActions>` `<AsFilters>` `<AsPresetPicker>` `<AsWfForm>` | Default field components (`AsInput`, `AsSelect`, `AsCheckbox`, …), default cells, default dialogs |

Tier-2 defaults are swap targets you compose through `:types` / `:components` prop maps, not template tags — so the resolver intentionally skips them. Composables (`useAsForm`, `useTable`, `useWfForm`) are not components and always need an explicit import. See [Styling: AsResolver](/styling/installation#vite-config-ts) for the full pattern.

## Atscript config

Create `atscript.config.js` (or `.ts`) at the project root so `asc` and `unplugin-atscript` can resolve the right plugins:

```js
// atscript.config.js
import ts from "@atscript/typescript";
import uiPlugin from "@atscript/ui/plugin";
import uiFnsPlugin from "@atscript/ui-fns/plugin";

export default {
  plugins: [ts(), uiPlugin(), uiFnsPlugin()],
};
```

If you use atscript-db tables or workflow forms, add their plugins:

```js
import dbPlugin from "@atscript/db/plugin";
import wfPlugin from "@atscript/moost-wf/plugin";

export default {
  plugins: [ts(), dbPlugin(), uiPlugin(), uiFnsPlugin(), wfPlugin()],
};
```

Each plugin teaches the compiler about its annotation namespace (`@ui.*`, `@db.*`, `@wf.*`, `@ui.fn.*`). Skip a plugin and the compiler will reject those annotations as unknown. The full atscript-config reference is at [atscript.dev/packages/typescript](https://atscript.dev/packages/typescript).

## Dynamic resolver (opt-in)

`@atscript/ui-fns` enables two things on top of static annotations:

- **`@ui.fn.*`** — any `@ui.*` value can be expressed as a function-string that gets compiled to a live computed property. Lets you say "this field is hidden when `formData.value.kind === 'guest'`" or "this column's title depends on the row".
- **`@ui.form.validate`** — cross-field validators expressed as function-strings; run after per-field `@expect.*` checks.

Activate by calling it once at startup — under SSR in both the client and the server entry ([why](/forms/dynamic-fields#install-the-resolver)):

```ts
import { installDynamicResolver } from "@atscript/ui-fns";
installDynamicResolver();
```

::: warning Security
Both features compile annotation strings into runtime functions via `new Function`. Only enable on builds where every `.as` file is trusted (i.e. your own source tree, vetted dependencies). Do not feed user-authored schemas through the dynamic resolver without sandboxing.
:::

Skip it entirely — don't install the package, don't call the function — if you only use static annotations. The static resolver in `@atscript/ui` handles `@meta.*`, `@expect.*`, and literal-valued `@ui.*` without any runtime compilation.

## Locale providers (optional)

The components ship with English texts for their built-in affordances ("Add item", "Clear filters", "Yes" / "No", workflow error messages). Provide the user's locale at the root of your app:

```vue
<!-- App.vue -->
<script setup lang="ts">
import { provideAsLocale } from "@atscript/vue-form";
import { provideCellLocale } from "@atscript/vue-table";

// Built-in texts + form number/date formatting
provideAsLocale(() => prefs.value.language);
// Table cells: language + time zone
provideCellLocale(() => ({ language: prefs.value.language, timezone: prefs.value.timezone }));
</script>
```

Translating the texts: [Language & Translations](/guide/i18n). Number, currency and date formatting are covered in [Forms: Locale](/forms/locale).

## Pre-built CSS without UnoCSS

If your app doesn't run UnoCSS at all, import a pre-baked stylesheet at the entry:

```ts
import "@atscript/ui-styles/css/all";
```

Per-package files (`form.css`, `table.css`, `wf.css`) exist too but **don't combine them** — they overlap on shared shortcuts. Use `all.css` for any multi-package consumer. The pre-built CSS uses the default theme + default icons; for theme tuning or icon overrides, switch back to the UnoCSS path. Full details at [Styling: Pre-built CSS](/styling/prebuilt-css).

## What's next

- [The `.as` file](./the-as-file) — annotation families you'll use here.
- [Forms](/forms/) — components, validation, custom field types.
- [Tables](/tables/) — query function, filtering, sorters, presets.
- [Styling](/styling/) — theme, icons, pre-built CSS, shortcut tree.
