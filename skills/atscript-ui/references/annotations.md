Authoritative reference for every `@ui.*` and `@wf.*` annotation.

## Contents

- [Cross-surface: @ui.type](#cross-surface-uitype)
- [@ui.form.\* (static)](#uiform-static)
- [@ui.form.grid.\*](#uiformgrid)
- [@ui.form.prefix._ / @ui.form.suffix._](#uiformprefix--uiformsuffix)
- [@ui.form.fn.\* (dynamic — requires @atscript/ui-fns)](#uiformfn-dynamic--requires-atscriptui-fns)
- [@ui.form.validate (dynamic)](#uiformvalidate-dynamic)
- [@ui.table.\* (static)](#uitable-static)
- [@ui.table.fn.\* (dynamic)](#uitablefn-dynamic)
- [@ui.dict.\* (value-help target)](#uidict-value-help-target)
- [@ui.valueHelp, @ui.valueHelp.distinct, @ui.literalLabel, @ui.valueLabel](#uivaluehelp-uivaluehelpdistinct-uiliterallabel-uivaluelabel)
- [@ui.nav.\* (model-level navigation)](#uinav-model-level-navigation)
- [@ui.array.\* (array control)](#uiarray-array-control)
- [@wf.\* (workflow side)](#wf-workflow-side)
- [@meta._ and @expect._ that vue-form/vue-table consume](#meta-and-expect-that-vue-formvue-table-consume)
- [@db.\* that vue-form/vue-table consume](#db-that-vue-formvue-table-consume)
- [Resolution precedence](#resolution-precedence)

## Cross-surface: @ui.type

`@ui.type "name"` — cell + input renderer type override, applied to whichever surface (form input OR table cell) lacks its own override. `@ui.form.type` / `@ui.table.type` wins per-surface.

| Constant  | Key       | Argument       | nodeType       |
| --------- | --------- | -------------- | -------------- |
| `UI_TYPE` | `ui.type` | `type: string` | `prop`, `type` |

**Built-in renderer ids**:

`text`, `password`, `number`, `decimal`, `select`, `textarea`, `checkbox`, `radio`, `date`, `datetime`, `time`, `paragraph`, `action`.

**Custom renderers use `@ui.form.component` / `@ui.table.component`, not `@ui.type`.** `@ui.type` is for the built-in id set; the type argument is "intentionally open-ended" only so consumer-defined renderer maps can extend the list.

```atscript
@ui.type "decimal"
amount: number
```

## @ui.form.\* (static)

All `nodeType: ["prop", "type"]` unless noted. Static = no fn compilation — values are read directly off `prop.metadata`.

| Annotation                           | Constant                 | Arguments                       | What it controls                                                                                                                                  |
| ------------------------------------ | ------------------------ | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.form.placeholder "text"`        | `UI_FORM_PLACEHOLDER`    | `text: string`                  | HTML placeholder.                                                                                                                                 |
| `@ui.form.hint "text"`               | `UI_FORM_HINT`           | `text: string`                  | Help text / tooltip rendered near the field.                                                                                                      |
| `@ui.form.classes "names"`           | `UI_FORM_CLASSES`        | `names: string`                 | CSS classes on the rendered field; **multiple, appended**. `nodeType` also `interface`.                                                           |
| `@ui.form.styles "css"`              | `UI_FORM_STYLES`         | `css: string`                   | Inline styles; **multiple, appended**. `nodeType` also `interface`.                                                                               |
| `@ui.form.autocomplete "value"`      | `UI_FORM_AUTOCOMPLETE`   | `value: string`                 | HTML `autocomplete` attribute.                                                                                                                    |
| `@ui.form.disabled`                  | `UI_FORM_DISABLED`       | (none)                          | Statically disabled.                                                                                                                              |
| `@ui.form.hidden`                    | `UI_FORM_HIDDEN`         | (none)                          | Statically hidden.                                                                                                                                |
| `@ui.form.optionalMode 'mode'`       | `UI_FORM_OPTIONAL_MODE`  | `mode: string`                  | `'business'` plain input / `'technical'` "Not set" tri-state, for an optional scalar (0.1.205+). `prop`; error on required / structured.          |
| `@ui.form.options "label", "value"?` | `UI_FORM_OPTIONS`        | `label: string, value?: string` | Static select/radio option; **multiple, replace**. Value defaults to label.                                                                       |
| `@ui.form.order n`                   | `UI_FORM_ORDER`          | `order: number`                 | Explicit ordering (lower first).                                                                                                                  |
| `@ui.form.type "name"`               | `UI_FORM_TYPE`           | `type: string`                  | Form-side renderer-type override. Built-in ids only; see `@ui.type`.                                                                              |
| `@ui.form.component "name"`          | `UI_FORM_COMPONENT`      | `name: string`                  | **Named component override** for custom renderers — looked up in the `components` map. `nodeType` adds `interface`. Wins over every `@ui.*.type`. |
| `@ui.form.attr "name", "value"`      | `UI_FORM_ATTR`           | `name: string, value: string`   | Custom attribute / prop on the input; **multiple, replace**. Passed via v-bind.                                                                   |
| `@ui.form.submit.text "text"`        | `UI_FORM_SUBMIT_TEXT`    | `text: string`                  | Submit button label. `nodeType: ["interface", "type"]` (top-level only).                                                                          |
| `@ui.form.label.singular "noun"`     | `UI_FORM_LABEL_SINGULAR` | `singular: string`              | Singular form for array fields — drives `Add <singular>` / `Remove <singular>` / per-item `#N` labels. Defaults to `"item"`.                      |
| `@ui.form.action "id", "label"?`     | `UI_FORM_ACTION`         | `id: string, label?: string`    | Form action button. Label falls back to `@meta.label`.                                                                                            |

## @ui.form.grid.\*

| Annotation                                   | Constant                | Arguments                          | Notes                                                                                                                                           |
| -------------------------------------------- | ----------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.form.grid.colSpan "desktop", "narrow"?` | `UI_FORM_GRID_COL_SPAN` | `desktop: string, narrow?: string` | Values: `"1"`..`"12"`, `"full"` (12), `"half"` (6), `"third"` (4). `narrow` applies to containers ≤480px and defaults to `"full"` when omitted. |
| `@ui.form.grid.rowSpan "desktop", "narrow"?` | `UI_FORM_GRID_ROW_SPAN` | `desktop: string, narrow?: string` | Values: `"1"`..`"6"`. `narrow` defaults to `"1"`.                                                                                               |

## @ui.form.prefix._ / @ui.form.suffix._

Adornments rendered around the input value. Order is `[prefix-icon][prefix-text][input][suffix-text][suffix-icon]`.

| Annotation                     | Constant              | Argument        | Notes                                                                                                     |
| ------------------------------ | --------------------- | --------------- | --------------------------------------------------------------------------------------------------------- |
| `@ui.form.prefix "text"`       | `UI_FORM_PREFIX`      | `value: string` | Literal prefix. Wins over currency from `@db.amount.currency*`.                                           |
| `@ui.form.prefix.ref "field"`  | `UI_FORM_PREFIX_REF`  | `field: string` | Sibling-field path whose runtime value drives the prefix. Static `prefix` wins when both set.             |
| `@ui.form.prefix.icon "class"` | `UI_FORM_PREFIX_ICON` | `class: string` | CSS class painting an icon glyph (typically a `i-mdi-*` preset-icons utility). Consumer manages safelist. |
| `@ui.form.suffix "text"`       | `UI_FORM_SUFFIX`      | `value: string` | Literal suffix. Wins over unit from `@db.unit*`.                                                          |
| `@ui.form.suffix.ref "field"`  | `UI_FORM_SUFFIX_REF`  | `field: string` | Sibling-field path whose runtime value drives the suffix.                                                 |
| `@ui.form.suffix.icon "class"` | `UI_FORM_SUFFIX_ICON` | `class: string` | Icon glyph class.                                                                                         |

## @ui.form.fn.\* (dynamic — requires @atscript/ui-fns)

Computed at render time. Argument is a JS function string compiled with `new Function`. Field-level fn signature: `(value, data, context, entry) => result`. The `TFnScope` shape passed to compiled functions is `{ v, data, context, entry, action? }`.

| Annotation                      | Constant                 | Return                              | What it controls                                                            |
| ------------------------------- | ------------------------ | ----------------------------------- | --------------------------------------------------------------------------- |
| `@ui.form.fn.label "fn"`        | `UI_FORM_FN_LABEL`       | `string`                            | Computed label.                                                             |
| `@ui.form.fn.description "fn"`  | `UI_FORM_FN_DESCRIPTION` | `string`                            | Computed description.                                                       |
| `@ui.form.fn.hint "fn"`         | `UI_FORM_FN_HINT`        | `string`                            | Computed hint.                                                              |
| `@ui.form.fn.placeholder "fn"`  | `UI_FORM_FN_PLACEHOLDER` | `string`                            | Computed placeholder.                                                       |
| `@ui.form.fn.disabled "fn"`     | `UI_FORM_FN_DISABLED`    | `boolean`                           | Computed disabled state.                                                    |
| `@ui.form.fn.hidden "fn"`       | `UI_FORM_FN_HIDDEN`      | `boolean`                           | Computed hidden state.                                                      |
| `@ui.form.fn.readonly "fn"`     | `UI_FORM_FN_READONLY`    | `boolean`                           | Computed readonly state.                                                    |
| `@ui.form.fn.value "fn"`        | `UI_FORM_FN_VALUE`       | `any`                               | Computed default value.                                                     |
| `@ui.form.fn.classes "fn"`      | `UI_FORM_FN_CLASSES`     | `string \| Record<string, boolean>` | Computed CSS classes.                                                       |
| `@ui.form.fn.styles "fn"`       | `UI_FORM_FN_STYLES`      | `string \| Record<string, string>`  | Computed inline styles.                                                     |
| `@ui.form.fn.options "fn"`      | `UI_FORM_FN_OPTIONS`     | `Array<TFormEntryOptions>`          | Computed select/radio options.                                              |
| `@ui.form.fn.attr "name", "fn"` | `UI_FORM_FN_ATTR`        | per-attr `any`                      | Computed attribute/prop. **multiple, replace**. Stored as `[{ name, fn }]`. |

**Form-level** (top scope `(data, context) => result`; `nodeType: ["interface", "type"]`):

| Annotation                         | Constant                     | Return    |
| ---------------------------------- | ---------------------------- | --------- |
| `@ui.form.fn.title "fn"`           | `UI_FORM_FN_TITLE`           | `string`  |
| `@ui.form.fn.description "fn"`     | `UI_FORM_FN_DESCRIPTION`     | `string`  |
| `@ui.form.fn.submit.text "fn"`     | `UI_FORM_FN_SUBMIT_TEXT`     | `string`  |
| `@ui.form.fn.submit.disabled "fn"` | `UI_FORM_FN_SUBMIT_DISABLED` | `boolean` |

```atscript
@ui.form.fn.disabled "(v, data) => !data.country"
city: string
```

## @ui.form.validate (dynamic)

`@ui.form.validate "fn"` — `UI_FORM_VALIDATE` — custom validator. Returns `true` for pass or an error message string. **Multiple, appended**. Runs before `@expect.*` validation; first non-`true` short-circuits.

```atscript
@ui.form.validate "(v) => v.includes('@') || 'must be an email'"
email: string
```

Signature: `(value, data, context, entry) => true | string`. Validator plugin: `uiFnsValidatorPlugin()` from `@atscript/ui-fns`.

`nodeType: ["prop", "interface", "type"]` (interface since 0.1.158). On an interface / object type / array / tuple it is a container rule: `value` is the whole container, the error is reported at the container's path and its children are still validated. On the form's root interface the error is form-level (`__form` banner); on a nested object prop it is at that prop's path.

## @ui.table.\* (static)

All `nodeType: ["prop", "type"]` unless noted.

| Annotation                       | Constant               | Arguments                     | What it controls                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------- | ---------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `@ui.table.width "css"`          | `UI_TABLE_WIDTH`       | `width: string`               | Default column width (any CSS width: `120px`, `15em`, `20ch`). User resize survives; column-menu Reset returns here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `@ui.table.fill`                 | `UI_TABLE_FILL`        | (none)                        | The column takes the spare width of a table wider than its columns, in place of the trailing filler column (since 0.1.201). Its width is its minimum; the table never shrinks below the sum of the column widths (scrolls sideways instead; widths must be CSS lengths, not keywords like `auto`). Resizing another column stays exact; dragging the fill column wider raises its minimum, narrower keeps it while it has spare width and lowers it below its minimum. First visible one in display order wins. `nodeType: ["prop"]`, not passed through prop references. Sets `ColumnDef.fill`. |
| `@ui.table.selectWith "path"`    | `UI_TABLE_SELECT_WITH` | `path: string`                | Extra sibling leaf path added to `$select` when this column is displayed; never rendered as its own column / toggle / config row; **multiple, appended**. See the `atscript-ui-tables` skill (cells → fetching sibling fields).                                                                                                                                                                                                                                                                                                                                                                  |
| `@ui.table.exclude`              | `UI_TABLE_EXCLUDE`     | (none)                        | Completely removes the field from the table — never a column, not displayable/filterable/sortable, absent from the config dialog. Stays in the type and remains a valid `@ui.table.selectWith` target, so its data can still ride in the payload.                                                                                                                                                                                                                                                                                                                                                |
| `@ui.table.attr "name", "value"` | `UI_TABLE_ATTR`        | `name: string, value: string` | Custom attribute on the rendered `<td>`; **multiple, replace**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `@ui.table.classes "names"`      | `UI_TABLE_CLASSES`     | `names: string`               | Classes on the cell `<td>`; **multiple, appended**. `nodeType` also `interface`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `@ui.table.styles "css"`         | `UI_TABLE_STYLES`      | `css: string`                 | Inline styles on the cell `<td>`; **multiple, appended**. `nodeType` also `interface`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@ui.table.type "name"`          | `UI_TABLE_TYPE`        | `type: string`                | Table-side renderer-type override (built-in ids only).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@ui.table.component "name"`     | `UI_TABLE_COMPONENT`   | `name: string`                | **Named component override** — looked up in the table `components` map. `nodeType` adds `interface`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `@ui.table.order n`              | `UI_TABLE_ORDER`       | `order: number`               | Initial column ordering (lower first). User reorder still mutates `columnNames`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |

## @ui.table.fn.\* (dynamic)

Per-row functions called as `(row, ctx, t)` (write `(row) => …`, never a bare expression or `({ row })`) — `row` is the current row's data object, `ctx` carries table-level context with at minimum `searchTerm`, `filters`, `sorters`, `rowIndex`, `t(text, params?)` translates a text. Needs `installDynamicResolver()`; before 0.1.165 every `@ui.table.fn.*` threw `ReferenceError`. Per-row+cell scope only; no `hidden`/`width`/`type`/`component`/`order` (those are column-level decisions).

| Annotation                       | Constant              | Return                                 |
| -------------------------------- | --------------------- | -------------------------------------- |
| `@ui.table.fn.attr "name", "fn"` | `UI_TABLE_FN_ATTR`    | per-attr `any`. **multiple, replace**. |
| `@ui.table.fn.classes "fn"`      | `UI_TABLE_FN_CLASSES` | `string \| Record<string, boolean>`    |
| `@ui.table.fn.styles "fn"`       | `UI_TABLE_FN_STYLES`  | `string \| Record<string, string>`     |

```atscript
@ui.table.fn.classes "(row) => row.amount < 0 ? 'text-error' : ''"
amount: number
```

## @ui.dict.\* (value-help target)

These live on the **target** type of a value-help reference (the dictionary/lookup table). `@db.rel.FK` on the source field points to a type whose props carry `@ui.dict.*`.

Read server-side by `AsValueHelpController` (`@atscript/moost-db`) and surfaced into the `/meta` response — no extra client wiring needed. (Same pattern as `AsDbReadableController` for `@db.table.filterable/sortable` + `@db.column.filterable/sortable`.)

| Annotation                        | Constant             | nodeType            | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------- | -------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.dict.label` (`arrangement?`) | `UI_DICT_LABEL`      | `prop`              | Since 0.1.207 the label of EVERY code bound to the dictionary (FK or `@ui.valueHelp`): cells, export, filter chips, read-only form fields, unfocused `AsRef` — `textKey` (default) / `keyText` / `text`; also the pickers' row text; 0.1.208+ also the dictionary's OWN table names a targeted row by it in the action dialog and a confirm's `$1` (`TableDef.label`, `state.identifierText(id)`: `Dune (3f2a…)`, key alone when the loaded row's text is empty); the label field is always in `$select`. Metadata `true` or the arrangement string. Without it — or when the caller cannot read the field (not in `/meta` `fields`, or write-only) — codes show alone (no lookup); the picker falls back to the first non-key string field. |
| `@ui.dict.descr`                  | `UI_DICT_DESCR`      | `prop`              | Secondary description in value-help picker.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `@ui.dict.attr`                   | `UI_DICT_ATTR`       | `prop`              | Additional attribute column in table-mode value help; **multiple, appended**.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `@ui.dict.filterable`             | `UI_DICT_FILTERABLE` | `prop`              | Picker UI shows this column as filterable. Surfaces as `meta.fields[name].filterable`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `@ui.dict.sortable`               | `UI_DICT_SORTABLE`   | `prop`              | Picker UI shows this column as sortable. Surfaces as `meta.fields[name].sortable`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@ui.dict.searchable`             | `UI_DICT_SEARCHABLE` | `prop`, `interface` | Participates in `$search`. On an interface, marks every `string` prop on the target as searchable. Surfaces as `meta.searchable`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## @ui.valueHelp, @ui.valueHelp.distinct, @ui.literalLabel, @ui.valueLabel

Since 0.1.148. Declared by the `@atscript/ui` plugin (editor completion / hover / go-to-definition included); need `@atscript/core` 0.1.100. All `nodeType: ["prop", "type"]`, travel through chain refs and `extends` (`passedWhenReferred` default).

| Annotation                                           | Constant                 | What it does                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ---------------------------------------------------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@ui.valueHelp` (`Target, 'field', filter?`)         | `UI_VALUE_HELP`          | Binds the field to a dictionary **without a foreign key** (presentation only). `field`: top-level scalar of the target, same design type as the host. `filter` (optional): field-to-literal comparisons of the target, AND'd into every picker query; fields pinned by `=` are hidden in the picker. Beats `@db.rel.FK`; the target is served by a moost-db controller (a `@db.table` / `@db.view` needs no literal `@db.http.path`, the controller stamps it).                                                                                                                                                                                                                                                                                                   |
| `@ui.valueHelp.fill 'local', 'targetField'` (repeat) | `UI_VALUE_HELP_FILL`     | Since 0.1.190, `prop` only, `passedWhenReferred: false`, replace-merge. In forms a pick writes `row[targetField]` into the sibling `local` (`useAsData().setSibling`, a committed edit). Only from the field's own binding (`@ui.valueHelp`, else `@db.rel.FK` help). `createFormDef` drops fills whose sibling is absent, derived or a navigation (read-only kept, 0.1.191+). The × clears a fill target while it still holds what the last pick wrote, never a host-ref target. Metadata `{ local, targetField }[]` → `ValueHelpInfo.fill` `{ local, target }[]`.                                                                                                                                                                                               |
| `@ui.valueHelp.column 'field'` (repeat)              | `UI_VALUE_HELP_COLUMN`   | Since 0.1.190, `prop` only, replace-merge, travels with the binding. The binding's picker tables (table filter dialog, form picker dialog, and since 0.1.207 the table's inline filter dropdown — `valueHelpColumns`) show exactly these target fields, in order; the form combobox / dropdown keep key + label + descr; the combobox adds listed key members to the key. A key member listed satisfies VH6 (0.1.191+; not on `select` / `radio`); a column the served dictionary lacks is left out. → `ValueHelpInfo.columns`.                                                                                                                                                                                                                                   |
| `@ui.valueHelp.label 'field', 'arrangement'?`        | `UI_VALUE_HELP_LABEL`    | Since 0.1.207, `prop` only, travels with the binding. The binding's label instead of `@ui.dict.label` — one label per binding: codes AND its pickers' row text (`resolveValueHelp(url, { info })` → `label` / `labelField`). Arrangement default: the dictionary's, else `textKey`. A label the caller cannot read (not served, not in `/meta` `fields`, write-only) counts as ABSENT → the dictionary's `@ui.dict.label` applies. LB1: needs the field's own binding (`@ui.valueHelp` or `@db.rel.FK`); LB2: a top-level string field of the target. Editor: `fieldScope` of the binding target. → `ValueHelpInfo.label`.                                                                                                                                        |
| `@ui.valueHelp.distinct`                             | `UI_VALUE_HELP_DISTINCT` | Table filters offer the column's stored values via `/query?$groupBy=`. Needs `/meta` `filterable` **and** `groupable`, and no dictionary / FK / literal help. Not in forms. A 4xx shows as an error in the picker.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `@ui.literalLabel 'value', 'Label'` (repeat)         | `UI_LITERAL_LABEL`       | Label for one union literal (`'2'` for the number `2`); unlabelled literals keep the raw text. Read by `extractLiteralOptions` → form options, cells, filter options and chips, export. A prop's labels are added to the referenced type's; for the same literal the prop's label wins, also on an array of a union (form options and table cells). The editor completes the union's literals for `value` and go-to-definition on it jumps to the literal.                                                                                                                                                                                                                                                                                                        |
| `@ui.valueLabel 'field', 'arrangement'?`             | `UI_VALUE_LABEL`         | Since 0.1.190, `prop` only, `passedWhenReferred: false`. The value is a code shown with the text of the string sibling `field`: `arrangement` `textKey` (default, `Berlin (BER)`) / `keyText` (`BER (Berlin)`) / `text` (`Berlin`); empty text → the code. Table cells + export (`ColumnDef.valueLabel`, the sibling joins `selectWith`), read-only form fields and the reference field while not focused (`TAsComponentProps.displayText()`, 0.1.207+; was the `valueLabel` prop). Wins over a dictionary label where the row is at hand; a filter chip (no row) shows the dictionary's label, if any. Sort / filter stay on the code. Render with `displayValue` (`siblingText`) / `arrangeText`; read with `valueLabelOf`. Metadata `{ field, arrangement? }`. |

**Host references (since 0.1.190).** In a `@ui.valueHelp` filter on a field, every right-hand field reference is a host reference: `targetField = Host.field` (`Host` = the interface declaring the field; in a mutating `annotate Host { … }` block, the annotated interface). Rule VH9: only as a top-level `and` conjunct with `=`, naming an existing top-level scalar field of the host (declared or inherited) of the same design type, not the bound field; anything else naming the host (under `or` / `not`, another operator, on the left, on a field of an inline structure or a nested entry, in an `annotate … as` copy) is a compile error; a type-level binding keeps literal-only comparisons. At run time `valueHelpFilter` lifts them into `ValueHelpInfo.hostFilter` (`filter` stays literal-only); a form adds `{ [target]: value }` while the sibling holds one non-empty value (`valueHelpScope`), else drops it. Forms only — table filters ignore them. They resolve by sibling name wherever the binding lands (extends, chain refs, served views). A host-pinned composite-key member is pinned only while the host field has a value, so VH6 still warns unless a fill writes the host field back from the picked row (`@ui.valueHelp.fill 'country', 'country'`) or the member is a `@ui.valueHelp.column` of the field (since 0.1.191; neither on a `select` / `radio`); while it has a value it is in `scope.pinned`, for custom pickers. Editor: the filter's `fieldScope` adds the host to `allowedTypes`; fill `local` scopes to the host, fill `targetField` / column `field` to the binding's target (read from the field's landed binding through atscript-db's `annotationTarget`, so inherited fields of generated table interfaces resolve).

Value-label rules: VL1 the sibling is missing, the field itself, or not a string (error, via db's `validateSiblingStringField`; dotted paths count as missing); VL2 next to `@ui.literalLabel`, own or from the type (error); VL3 on a field with a binding of its own whose `@ui.valueHelp.fill` does not write the sibling (warning — the text goes stale after a pick). Editor: `field`'s `valueScope` offers the string siblings (`siblingStringFields`, inherited included, never the field itself) with go-to-definition, inline and in an `annotate` entry; `arrangement` completes from `values`.

Fill / column rules: FL1 / CL1 the field has no binding of its own (error); FL2 `local` missing, dotted, the bound field, or not scalar (error); FL3 / CL2 the target field missing, dotted or not scalar (error); FL4 design types differ (error); FL5 `local` is `@db.column.derived`, `@db.compute`, `@db.compute.host` (the two view markers since 0.1.203) or a navigation (warning — the write is skipped; since 0.1.191 a `@meta.readonly` `local` is written and draws no warning). Fills are refused on a field of an inline structure and in an `as` copy. An `annotate` entry that replaces `@ui.valueHelp` re-checks the field's existing fills and columns against the new target.

The compiler reports a wrong target or field, a host / field type mismatch, a filter outside the target, repeating values (warning) and a target that is neither a `@db.table` / `@db.view` nor has `@db.http.path` (warning); `@ui.valueHelp.distinct` on a non-string / non-number field (a `number.timestamp` included), off a DB table, or on a non-dimension of a strict aggregate table; `@ui.literalLabel` on a host that is neither a literal union nor a boolean (or an array of one; `null` members are ignored), for a value that is not one of its literals (`'true'` / `'false'` on a boolean), or twice for one literal.

**`@ui.literalLabel` on booleans (since 0.1.165).** On `boolean` (`boolean?`, `boolean | null`, `boolean[]`) the values are `'true'` / `'false'` only (the editor completes them); unlabelled values read `DEFAULT_BOOLEAN_LABELS` (`Yes` / `No`, exported from `@atscript/ui`). `extractLiteralOptions` answers a boolean with the options `true` / `false`, so a boolean table column behaves as a two-value enum (picker, cells, chips, export use the labels; filter values stay real booleans), and a form keeps the checkbox, showing the label only when the field is read-only (`boolean | null` variants and `boolean[]` items take the enclosing prop's labels via `FormFieldDef.labelsFrom` → `resolveOptions(prop, scope, labelsFrom)`; select / radio / multiselect bind `optionValue(opt)`, so they write typed `true` / `3`). `null` members of a union are skipped (`'a' | 'b' | null` keeps its options).

## @ui.nav.\* (model-level navigation)

`nodeType: ["interface", "type"]` — these sit on the **model**, not on a prop, and are not inherited through references (`passedWhenReferred: false`). Read by `buildModelRoutes(models)` from `@atscript/ui`, which derives a sorted route registry (`TModelRoute[]`) from a model list — typically the `atscriptModels` manifest generated by `dbPlugin({ manifest: "src/models.gen.ts" })` in `atscript.config`. Consumers map the registry to their router + side-nav once; every new `@db.table` / `@db.view` model appears automatically.

| Annotation             | Constant        | Arguments       | What it controls                                                                                                                     |
| ---------------------- | --------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `@ui.nav.group 'name'` | `UI_NAV_GROUP`  | `group: string` | Nav section (`route.group`). Models sharing a value belong to one section; grouping/rendering is the consumer's job.                 |
| `@ui.nav.order n`      | `UI_NAV_ORDER`  | `order: number` | Sort position (`route.order`) — ascending, undefined last, stable ties.                                                              |
| `@ui.nav.hidden`       | `UI_NAV_HIDDEN` | (none)          | Opt-out for API-only models. Route is **still returned** with `hidden: true` — the consumer filters (unfiltered `v-for` renders it). |

`buildModelRoutes` contract: only `@db.table` / `@db.view` / `@db.view.for` models are included (others skipped silently); path precedence `@db.http.path` > string `@db.table`/`@db.view` name > type id as-is (mirrors moost-db's controller prefix resolution, so the path matches a token-bound `@TableController(Model)` mount), normalized without leading/trailing slashes (empty → omitted); label from `@meta.label` else humanized last path segment; `kind` is `'view'` for views, `'table'` otherwise. Don't re-sort the result — input already carries the stable order tiebreak.

```atscript
@db.table 'orders'
@db.http.path '/api/orders'
@ui.nav.group 'Sales'
@ui.nav.order 1
export interface OrdersTable {
```

Full pipeline + router/nav mapping examples: https://ui.atscript.dev/tables/model-routes

## @ui.array.\* (array control)

`nodeType: ["prop"]` only.

| Annotation                      | Argument        | Default      | What it controls          |
| ------------------------------- | --------------- | ------------ | ------------------------- |
| `@ui.array.add.label "text"`    | `label: string` | `"Add item"` | Add-item button label.    |
| `@ui.array.remove.label "text"` | `label: string` | `"Remove"`   | Remove-item button label. |

## @wf.\* (workflow side)

Registered by `wfPlugin()` from `@atscript/moost-wf/plugin`. All require the workflow runtime — install the plugin in `atscript.config.ts` server-side.

| Annotation                     | Argument                            | nodeType            | Where it's read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------------------------ | ----------------------------------- | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@wf.context.pass "key"`       | `key: string`; **multiple, append** | `interface`, `type` | `serializeFormSchema` strips context.pass-listed keys from the wire payload. Whitelist of context keys to pass to the client form — only listed keys are extracted from workflow state and included in the `inputRequired` response. Prevents leaking internal state to the browser.                                                                                                                                                                                                                                 |
| `@wf.action.withData "id"`     | `id: string`                        | `prop`, `type`      | Drives action validation with `deepPartial=true` — accepts partial form data. Use for "save draft" / soft-validated actions.                                                                                                                                                                                                                                                                                                                                                                                         |
| `@wf.store.fromContext "path"` | `path: string`                      | `prop`              | At `AsWfStore.set()` the wf-state row gets a shadow top-level column whose value is copied from `state.context.<path>`. Path is plain dot-notation (`a.b`) — no array indices / wildcards / bracket access. PKs (`@meta.id`) are rejected. Field must be optional or carry `@meta.default` / `@db.default` (context shape varies between steps and path-misses write null). Field's resolved primitive must be `string \| number \| boolean` — no arrays, objects, decimal, or timestamp. Validated at compile time. |

```atscript
@wf.context.pass 'tenant'
@wf.context.pass 'role'
interface ApprovalFlow {
  @meta.id
  id: string

  @wf.store.fromContext 'approval.approver'
  approver?: string

  @wf.action.withData 'saveDraft'
  saveDraft: action
}
```

Constant: `WF_ACTION_WITH_DATA` (`wf.action.withData`). `wf.context.pass` and `wf.store.fromContext` have no exported constants in `@atscript/ui` — only `wf.action.withData` is referenced from form-side consumers.

## @meta._ and @expect._ that vue-form/vue-table consume

These come from `@atscript/core` — full reference in the `atscript` skill. Subset relevant to forms/tables:

| Annotation                        | Constant in `@atscript/ui`  | Used by                                                                                                                                                                                                    |
| --------------------------------- | --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@meta.label "text"`              | `META_LABEL`                | Form label, table column header.                                                                                                                                                                           |
| `@meta.description "text"`        | `META_DESCRIPTION`          | Form field description, table column tooltip.                                                                                                                                                              |
| `@meta.required`                  | `META_REQUIRED`             | Validator (non-empty string / checked boolean). The `*` marker follows the validator (0.1.208+, `isFieldRequired`), not this key alone.                                                                    |
| `@meta.default <value>`           | `META_DEFAULT`              | Form initial value, primitive init fallback.                                                                                                                                                               |
| `@meta.id`                        | `META_ID`                   | Primary-key marker. Rejected by `@wf.store.fromContext`.                                                                                                                                                   |
| `@meta.readonly`                  | `META_READONLY`             | Form readonly; locks the fields inside an object / array / tuple / union too (0.1.203+). A display flag: still validated + sent when changed (0.1.205+; server-owned fields come from `/meta` `readOnly`). |
| `@meta.sensitive`                 | `META_SENSITIVE`            | Marks values that must be masked (e.g. passwords).                                                                                                                                                         |
| `@expect.minLength n`             | (no const)                  | String/array min length.                                                                                                                                                                                   |
| `@expect.maxLength n`             | `EXPECT_MAX_LENGTH`         | Used by `computeDefaultColumnWidth` to derive table column width.                                                                                                                                          |
| `@expect.array.uniqueItems`       | `EXPECT_ARRAY_UNIQUE_ITEMS` | Array items unique; the field's control gets `uniqueItems` (0.1.208+); set-semantics diff.                                                                                                                 |
| `@expect.min n` / `@expect.max n` | (no const)                  | Numeric bounds.                                                                                                                                                                                            |
| `@expect.exclusiveMin/Max n`      | (no const)                  | Numeric bounds, `n` itself rejected.                                                                                                                                                                       |
| `@expect.pattern "re"`            | (no const)                  | Regex validation.                                                                                                                                                                                          |
| `?:` (optional prop syntax)       | —                           | Drives `ColumnDef.nullable` (drops `null` / `notNull` filter ops on non-nullable cols); form: plain input / toggle.                                                                                        |

See the `atscript` skill for the full list of `@meta.*` / `@expect.*` annotations.

## @db.\* that vue-form/vue-table consume

These come from `@atscript/db/plugin`. Subset surfaced via vue-form / vue-table:

| Annotation                              | Constant in `@atscript/ui`                         | Where it's read                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --------------------------------------- | -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@db.rel.FK "TargetType"`               | `DB_REL_FK`                                        | Foreign-key marker. Drives `extractValueHelp(prop)` → `ValueHelpInfo`; since 0.1.134 the marker may sit anywhere along a reference chain (view field → source column → dictionary).                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `@db.http.path "/route"`                | `DB_HTTP_PATH`                                     | HTTP path for the value-help target's `/meta` endpoint.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `@db.amount.currency "EUR"`             | `DB_AMOUNT_CURRENCY`                               | Literal ISO currency code. Mapped to `ColumnDef.currencyCode`; drives form `$` prefix and table cell formatting.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `@db.amount.currency.ref "field"`       | `DB_AMOUNT_CURRENCY_REF`                           | Sibling-field reference for currency code. Mapped to `ColumnDef.currencyRefField`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `@db.unit "kg"`                         | `DB_UNIT`                                          | Literal unit-of-measure. Mapped to `ColumnDef.unitCode`; drives suffix.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `@db.unit.ref "field"`                  | `DB_UNIT_REF`                                      | Sibling-field reference for unit. Mapped to `ColumnDef.unitRefField`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `@db.column.precision precision, scale` | `DB_COLUMN_PRECISION`                              | Decimal precision/scale; `scale` mapped to `ColumnDef.precisionScale` and used by decimal cell + input enforcement.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `@db.index.fulltext`                    | (no const — read by `MetaResponse.searchable`)     | Marks the table as searchable; surfaces as `meta.searchable=true`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `@db.column.version`                    | (no const — read via `MetaResponse.versionColumn`) | Marks one `number.int` field as the server-managed OCC version column. SQL adapter auto-creates with `NOT NULL DEFAULT 0` and auto-bumps on every update; the column name surfaces as `meta.versionColumn`. `createFormDef(type, { versionColumn })` excludes the prop from `fields[]` (so renderers don't paint it) while keeping the value in `flatMap` + form data for the server's `$cas` lift. `createTableDef` skips it from `def.columns`; `resolveValueHelp` skips it from `primaryKeys` / `filterableFields` / `sortableFields` / `attrFields`. See the `atscript-db` skill (OCC reference) and the `atscript-ui-forms` skill's OCC edit pattern. |
| `@db.onUpdate.now`                      | (no const)                                         | Server sets the field on every update/replace and ignores a sent value (`number.timestamp.updated` carries it with `@db.default.now`; `/meta` keeps it from `@atscript/db` 0.1.156). `createFormDef(type, { mode: "edit" })` marks it `FormFieldDef.derived` (read-only, never validated, never in `buildFormDiff`); a create form keeps it editable. Since 0.1.154.                                                                                                                                                                                                                                                                                       |
| `@db.onUpdate.inc`                      | (no const)                                         | Change counter: server starts it at `0` on insert and increments it on every update/replace, ignoring a sent value (top-level integer; `@atscript/db` 0.1.162+). `createFormDef(type, { mode: "edit" })` marks it `FormFieldDef.derived` like `@db.onUpdate.now`; a create form keeps it editable and may leave it empty. Since `@atscript/ui` 0.1.159.                                                                                                                                                                                                                                                                                                    |

`@db.amount.*` and `@db.unit.*` only contribute a prefix/suffix when **no** explicit `@ui.form.prefix*` / `@ui.form.suffix*` is set on the prop.

Full reference in the `atscript-db` skill.

## Resolution precedence

**Form component dispatch**:

```text
@ui.form.component (named in components map; FormFieldDef.component, 0.1.208+)
  > @ui.form.type / @ui.type (structural-kind override stored as customType on FormFieldDef)
  > FormFieldDef.type (the structural type — 'array', 'object', 'union', 'tuple', or a primitive)
```

For primitives, `customType` is undefined: any `@ui.form.type` value is folded into `FormFieldDef.type` directly at `createFormDef` time so the single-key lookup in the types map still matches. For structured kinds (array/object/union/tuple) the override goes into `customType` so the structural type guards (`isArrayField`, `isObjectField`, `isUnionField`, `isTupleField`) keep working downstream.

**Table cell dispatch** mirrors this — `ColumnDef.component` (from `@ui.table.component`) wins, then `ColumnDef.type` (from `@ui.table.type` → `@ui.type` → inferred from `designType`).

**Static vs dynamic resolution**:

- `StaticFieldResolver` (default) reads only static metadata; ignores fn keys and returns `undefined`. `hasComputedAnnotations()` always `false`.
- `DynamicFieldResolver` (from `@atscript/ui-fns`, activated via `installDynamicResolver()`) reads the fn key first; if a compiled fn returns a non-`undefined` value, use it; otherwise fall back to the static key.
- Both resolvers honour `TResolveOptions`: `staticAsBoolean` coerces any non-`undefined` static value to `true`; `transform(raw)` lets the caller post-process the static value.

**Prefix/suffix conflicts**: literal `@ui.form.prefix` wins over `@ui.form.prefix.ref` (both wins over `@db.amount.currency*`). Same for suffix vs `@db.unit*`.
