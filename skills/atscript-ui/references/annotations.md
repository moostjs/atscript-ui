# Annotations that forms and tables read

"On": F = a field, T = a named type (`export type Status = …`: every field of it gets the annotation), I = an interface. An annotation of the field wins over that of its type, a function over the fixed value. "×n" can be repeated. All arguments are texts in quotes, except numbers of `order`, `@expect.*` and precision.

## Forms: texts, rules, state

| Annotation                                                                       | On    | Effect                                                                                                                           |
| -------------------------------------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------- |
| `@meta.label 'Note'`                                                             | F T I | label, title of a section or the form, head of a column. Without it the name in words                                            |
| `@meta.description '…'`                                                          | F T I | text below the label; tooltip of a column head                                                                                   |
| `@ui.form.placeholder`, `@ui.form.hint`                                          | F T   | grey text in the input; text below it (an error takes its place)                                                                 |
| `@ui.form.submit.text 'Save'`                                                    | I T   | submit button                                                                                                                    |
| `@ui.form.submit.hidden`                                                         | I T   | no submit button, and Enter does not submit: for a form with actions only                                                        |
| `@ui.form.label.singular 'line'`                                                 | F T   | "Add line" of a list                                                                                                             |
| `@ui.array.add.label`, `@ui.array.remove.label`                                  | F     | the whole text of these buttons                                                                                                  |
| `@meta.default 'open'`                                                           | F T   | start value, always written as a text; the text of a `ui.paragraph`                                                              |
| `@meta.required 'Message'?`                                                      | F T   | only `string` (not empty) and `boolean` (must be `true`). Other required fields need nothing: their message is `@expect.message` |
| `@expect.message 'When?'`                                                        | F T   | message for a missing or wrongly typed value                                                                                     |
| `@expect.min 1, 'msg'?`, `.max`, `.exclusiveMin`, `.exclusiveMax`, `@expect.int` | F T   | `number` only, not `decimal` / `long`                                                                                            |
| `@expect.minLength 1, 'msg'?`, `.maxLength`                                      | F T   | texts and lists; locks Remove / Add; `maxLength` sizes a column                                                                  |
| `@expect.pattern '^[A-Z]{2}$', 'flags', 'msg'` ×n                                | F T   | the flags come second: `''` for none                                                                                             |
| `@expect.array.uniqueItems`, `@expect.array.key`                                 | F     | no value twice; the key of a line, so that a save sends changed lines only                                                       |
| `@normalize.trim`, `.lowercase`, `.uppercase`                                    | F T   | before the rules and the submit                                                                                                  |
| `@ui.form.validate '(v, data, ctx, entry, t) => … \|\| "msg"'` ×n                | F I T | own rule: `true` or the message. On an I: rule of the whole object, error at its path (`__form` for the form). Browser only      |
| `@meta.readonly`                                                                 | F T   | not editable, still checked and sent; also locks everything inside an object                                                     |
| `@ui.form.disabled`                                                              | F T   | the same, greyed out; locks the button of an action                                                                              |
| `@ui.form.hidden`                                                                | F T   | not shown, keeps its value, still checked                                                                                        |
| `@ui.form.optionalMode 'technical'`                                              | F     | optional single value with "Not set"; default `'business'`, a plain input                                                        |

`@meta.sensitive` changes nothing in a form: take `@ui.form.type 'password'`.

## Forms: layout and inputs

| Annotation                                           | On    | Effect                                                                                                                                                         |
| ---------------------------------------------------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.form.order 10`                                  | F T   | smaller first; fields without it last, in the order of the type                                                                                                |
| `@ui.form.grid.colSpan 'half', '12'?`                | F T   | `'1'`–`'12'`, `'full'`, `'half'`, `'third'`; the second is for a narrow form (default full)                                                                    |
| `@ui.form.grid.rowSpan '2', '1'?`                    | F T   | `'1'`–`'6'`                                                                                                                                                    |
| `@ui.form.pushDown`                                  | F T   | below the submit button                                                                                                                                        |
| `@ui.form.classes`, `@ui.form.styles` ×n             | F T I | CSS classes, inline CSS                                                                                                                                        |
| `@ui.form.attr 'rows', '6'` ×n                       | F T   | one prop of the component; `'inputmode', 'text'` chooses the keyboard of a phone                                                                               |
| `@ui.form.type 'textarea'`                           | F T   | built-in input: `text` `textarea` `password` `number` `decimal` `select` `radio` `checkbox` `multiselect` `tags` `date` `datetime` `time` `paragraph` `action` |
| `@ui.type 'textarea'`                                | F T   | the same for forms and tables; the one of the surface wins                                                                                                     |
| `@ui.form.component 'stars'`                         | F I T | own component, a name in the `components` map. Wins over every type                                                                                            |
| `@ui.form.autocomplete 'email'`                      | F T   | `'one-time-code'` for codes, `'username webauthn'` for passkeys in the autofill                                                                                |
| `@ui.form.prefix '+31'`, `@ui.form.suffix 'per box'` | F T   | text before / after the input; wins over currency and unit                                                                                                     |
| `@ui.form.prefix.ref 'country'`, `.suffix.ref`       | F T   | the value of a sibling field                                                                                                                                   |
| `@ui.form.prefix.icon 'i-as-search'`, `.suffix.icon` | F T   | a CSS class; UnoCSS has to find it (`content` includes `.as`, or `safelist`)                                                                                   |
| `@ui.form.options 'Label', 'value'?` ×n              | F T   | options that are not in the type                                                                                                                               |
| `@ui.form.action 'id', 'Text'?`                      | F T   | a button on a `ui.action`, a link below an input elsewhere. Not in rows of a list or variants of a union                                                       |

Types without data: `ui.paragraph` (text), `ui.action` (button). With data: `ui.select`, `ui.radio` (`string`), `ui.checkbox` (`boolean`).

## Forms: functions

Need [`installDynamicResolver()`](getting-started.md#styles-and-start). On a field they get `(v, data, context, entry, t)`, on the interface of the form `(data, context, t)`. `data` is the whole form, `context` the `formContext` of your page or the keys passed by a workflow.

| `@ui.form.fn.…`                                                           | Returns                                                                      |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `hidden`, `disabled`, `readonly`                                          | `true`                                                                       |
| `value`                                                                   | start value; with `@meta.readonly` it follows at each change                 |
| `options`                                                                 | texts or `{ key, label, description? }[]`                                    |
| `label`, `description`, `hint`, `placeholder`                             | text                                                                         |
| `classes`, `styles`                                                       | text or object; **added** to the fixed ones                                  |
| `attr 'name', '(v) => …'` ×n                                              | value of one prop                                                            |
| `title`, `description`, `submit.text`, `submit.disabled`, `submit.hidden` | on the interface; `title` also on that of a section, with the five arguments |

- Values can be missing: `data.pieces ?? 0`, `data.shipTo?.city`, `Number(data.price ?? 0)`.
- After a change of options the old value stays in the data: add a `@ui.form.validate` with `entry.options`.
- A returned text is translated when it is exactly one of your texts. With a value in it: `t("Hello {name}", { name })`. `fn.value` and `fn.attr` are never translated.
- A function that throws keeps its last result; `fn.value` leaves the field empty.

## Tables

On the type of the **server**: the table reads them from `/meta`.

| Annotation                                                                   | On      | Effect                                                                                                                                                                 |
| ---------------------------------------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.table.order 1`                                                          | F T     | smaller first, the others after them                                                                                                                                   |
| `@ui.table.width '12em'`                                                     | F T     | start width, a CSS length                                                                                                                                              |
| `@ui.table.fill`                                                             | F       | takes the space that is left                                                                                                                                           |
| `@ui.table.total 'avg'`                                                      | F       | first total of a measure in a [table with totals](../../atscript-ui-tables/references/totals.md), default `sum`; `countDistinct` also at a dimension                   |
| `@ui.table.period 'week'`                                                    | F       | first period of a dimension that is a `number.timestamp`, default `month`                                                                                              |
| `@ui.table.exclude`                                                          | F T     | no column, filter, sorting or setting. Not a protection: every reader can ask for the field                                                                            |
| `@ui.table.type 'date'`                                                      | F T     | `text` `number` `boolean` `date` `datetime` `relative` `array` `object` `union` `enum` `ref`. On a stored number or text `'date'` / `'number'` also changes the filter |
| `@ui.table.component 'status'`                                               | F T I   | own cell, a name in the `components` map                                                                                                                               |
| `@ui.table.selectWith 'city'` ×n                                             | F T I   | also loads this field, for a cell or function that reads it: a row has only the fields of visible columns                                                              |
| `@ui.table.classes`, `@ui.table.styles` ×n, `@ui.table.attr 'title', '…'` ×n | F T (I) | on each `<td>`                                                                                                                                                         |
| `@ui.table.fn.classes '(row, ctx, t) => …'`, `.styles`, `.attr 'title', '…'` | F T     | per cell, needs `installDynamicResolver()`; `ctx` has `searchTerm`, `filters`, `sorters`, `rowIndex`. Classes and styles add up, an attribute replaces                 |

## @ui.valueHelp, @ui.valueHelp.distinct, @ui.literalLabel, @ui.valueLabel

| Annotation                                                | On  | Effect                                                                                                                                                               |
| --------------------------------------------------------- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.literalLabel 'open', 'Open'` ×n                      | F T | label of one value of a union, in forms, cells, filters, export. `boolean`: `'true'`, `'false'`. Third argument: one sentence that a radio shows below the label     |
| `@db.rel.FK` on `customerId: Customer.id`                 | F   | picker in forms, filter and text in tables. Needs `@db.http.path` on `Customer`, else a plain input                                                                  |
| ``@ui.valueHelp City, 'id', `active = true` ``            | F T | the same without a foreign key; wins over it. The third argument, a condition, can be left out. Nothing is enforced on the server                                    |
| ``@ui.valueHelp City, 'id', `country = ShipTo.country` `` | F   | list follows the sibling `country` of `ShipTo`, the interface of the field: only `=`, joined by `and`; left out while empty. A value picked before stays. Forms only |
| `@ui.valueHelp.fill 'zip', 'zip'` ×n                      | F   | a pick writes the field of the row (second) into the sibling (first), also a read-only one                                                                           |
| `@ui.valueHelp.column 'name'` ×n                          | F   | the columns of the picker dialog, all of them, in order                                                                                                              |
| `@ui.valueHelp.label 'name', 'text'?`                     | F   | another field as the text of the code                                                                                                                                |
| `@ui.valueLabel 'cityName', 'keyText'?`                   | F   | the text stands in a sibling of the same row; wins over the dictionary. Add a fill that writes it                                                                    |
| `@ui.valueHelp.distinct`                                  | F T | the filter of a table offers the stored values. `string` / `number`, on a type with `@db.http.path`. Not for forms                                                   |

Arrangement: `'textKey'` "Berlin (BER)" (default), `'keyText'` "BER (Berlin)", `'text'` "Berlin". Sorting and filtering stay on the code.

On the table to pick from: `@ui.dict.label 'textKey'?` (without it codes stand alone), `@ui.dict.descr` (second text), `@ui.dict.attr` (more columns), `@ui.dict.searchable` (F, or I for all texts), `@ui.dict.filterable`, `@ui.dict.sortable`.

## @ui.nav.\* (model-level navigation)

`@ui.nav.group 'Sales'`, `@ui.nav.order 1`, `@ui.nav.hidden` stand on the interface of a table. `dbPlugin({ manifest: "models.ts" })` writes `src/models.ts` with `atscriptModels` at each `npx asc`:

```ts
import { buildModelRoutes } from "@atscript/ui";
import { atscriptModels } from "./models";

export const modelRoutes = buildModelRoutes(atscriptModels).filter((route) => !route.hidden);
```

- An entry has `path` (`"api/orders"`, no slashes around), `label`, `kind` (`table` / `view`), `group`, `order`, `hidden`, `model`, sorted already. Hidden ones are in the list: filter them yourself.
- Path: `@db.http.path`, else the name in `@db.table` / `@db.view`, else the type id. Add a global prefix yourself.
- Routes of the app need a prefix such as `/data/`: at the bare path a reload reaches the API. Give the table `url={"/" + route.path}` and `key={route.path}`.

## @db.\* that the UI reads

| Annotation                                                                          | Form                                                                                                                             | Table                                                                                                                                              |
| ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@db.amount.currency 'EUR'`, `.currency.ref 'currency'`                             | sign and digits                                                                                                                  | amount                                                                                                                                             |
| `@db.amount.minor 'EUR'`, `.minor.ref 'currency'`, digits as a second argument      | stored cents: shows and takes `19.99`, holds `1999` ([fields.md](../../atscript-ui-forms/references/fields.md#amounts-in-cents)) | the same; filters by `19.99`                                                                                                                       |
| `@db.unit 'kg'`, `.unit.ref 'unit'`                                                 | unit                                                                                                                             | unit                                                                                                                                               |
| `@db.column.precision 10, 2`                                                        | second number: digits                                                                                                            | digits                                                                                                                                             |
| `@db.default…`                                                                      | optional in a form for a new record                                                                                              |                                                                                                                                                    |
| `@db.onUpdate.now`, `.inc`, `@db.writable.create`                                   | read-only with `mode: "edit"`                                                                                                    |                                                                                                                                                    |
| `@db.writable.update`                                                               | read-only in a new record                                                                                                        |                                                                                                                                                    |
| `@db.column.derived`, `@db.compute`, `@db.compute.host`                             | read-only, never sent                                                                                                            | `.host`: no filter, no sorting                                                                                                                     |
| `@db.column.version` (`.token`)                                                     | not shown, sent as `$cas`                                                                                                        | no column, stays in the row                                                                                                                        |
| `@db.writeOnly`                                                                     | starts empty; left empty it keeps the secret                                                                                     | no column                                                                                                                                          |
| `@db.json`                                                                          | sent whole                                                                                                                       | one column                                                                                                                                         |
| `@db.rel.to` / `.from` / `.via`                                                     | left out unless the field has a `@ui.form.*`                                                                                     |                                                                                                                                                    |
| `@db.index.fulltext 'name'`                                                         |                                                                                                                                  | the search box looks here                                                                                                                          |
| `@db.table.filterable 'manual'` + `@db.column.filterable`, the same with `sortable` |                                                                                                                                  | only these can be filtered / sorted                                                                                                                |
| `@db.column.dimension`, `@db.column.measure`                                        |                                                                                                                                  | makes groups, gets totals: [totals.md](../../atscript-ui-tables/references/totals.md). From the first mark on the server groups only by dimensions |

## @wf.\*

`@wf.context.pass`, `@wf.action.withData`, `@wf.store.fromContext`: [atscript-ui-wf](../../atscript-ui-wf/SKILL.md).

## A field that refers to another one

`email: Customer.email` takes over most annotations. **Not** taken over, so repeat them: `@meta.required`, `@meta.readonly`, `@meta.default`, `@ui.form.hidden` / `.disabled` / `.order` / `.optionalMode` / `.prefix.ref` / `.suffix.ref`, `@ui.valueHelp.fill`, `@ui.valueLabel`, `@ui.dict.*`, `@ui.table.order` / `.fill` / `.exclude` / `.selectWith` / `.total` / `.period`, and all `@db.*` except `@db.amount.currency 'EUR'`, `@db.amount.minor 'EUR'` and `@db.unit 'kg'`. Their `.ref` forms are lost: repeat `@db.amount.minor.ref 'currency'`, else the form and the table show `1999` in place of €19.99.
