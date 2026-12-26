# Functions of `@atscript/ui`

For code without our components, for a component of your own, on a server or in a test. `<AsForm>` and `<AsTableRoot>` call all of this by themselves. The logic of filters, queries, addresses and saved views is in `@atscript/ui-table`: see `atscript-ui-tables`. Signatures: https://ui.atscript.dev/api/ui.

## Requests

| Task                                                       | Call                                                                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Token, headers, own `fetch` for all tables, forms, pickers | `setDefaultClientFactory(factory)`, once, before the first of them. One table or form: its prop `clientFactory`                                                                 |
| A client for requests of your own                          | `getDefaultClientFactory()<typeof Order>("/api/orders")`                                                                                                                        |
| User signed in, signed out, changed the role               | ``setMetaCacheIdentity(`${user.id}:${user.role}`)``, `null` when signed out. Tables that stay on the page get the user as `key`. It also switches on the memory for saved views |
| Empty the memory of `/meta` and dictionaries               | `resetMetaCache()`; a memory of your own: `onMetaCacheReset(listener)`                                                                                                          |
| Your code wrote to a table that pickers read               | `invalidateValueHelpCache()`                                                                                                                                                    |
| `/api/shops/:shop/orders`, same `/meta` for each shop      | `metaKey` with the pattern on the table (Vue `meta-key`): the next shop costs a `304`                                                                                           |

```ts
import { Client } from "@atscript/db-client";
import { setDefaultClientFactory } from "@atscript/ui";

setDefaultClientFactory(
  (url, options) => new Client(url, { ...options, headers: { "X-Shop": "berlin" } }),
);
```

- **Always spread `options`**: they carry the language and what the memory of `/meta` needs.
- A factory that keeps its clients keeps one for each address **and** `options.locale`.
- On a server never share a client between requests: it remembers the `/meta` of the first user.

## A form without components

```ts
import { createFormData, createFormDef, formPayload, getFormValidator } from "@atscript/ui";
import { Order } from "./order.as";

const def = createFormDef(Order); // once for each type
const formData = createFormData(Order); // { value: { … } }: the start values of a new record
const validate = getFormValidator(def);

const order = validate.normalize(formData.value); // trims etc.; validate and send this
const errors = validate({ data: order }); // { due: "When is it due?", … }, {} when valid
const body = formPayload(def, order); // without what the form must not send
```

| Function                                                              | Know                                                                                                                                                                                                                                                                                                                                                                |
| --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createFormDef(type, { mode, metaFields, versionColumn })`            | `mode: "edit"` for a stored record: an emptied optional field becomes `""` / `null` and is saved, `@db.onUpdate.*` and `@db.writable.create` are read-only. `metaFields: meta.fields` for every type that came from `/meta`: what this user may not write is then read-only. The version column is not shown but stays in the data; `versionColumn: false` shows it |
| `createFormData(type, createFormValueResolver(undefined, context))`   | required numbers, decimals, dates and references without a default are missing in the data                                                                                                                                                                                                                                                                          |
| `getFormValidator(def)({ data, context })`                            | takes the record, not the container. `__form` is the key for the whole form. Runs `@ui.form.validate` only after `installDynamicResolver()`                                                                                                                                                                                                                         |
| `validatorErrorsToMap(errors)`, `mergeErrorMaps(…)`, `FORM_ERROR_KEY` | errors by path; the first message of a path, the last map wins                                                                                                                                                                                                                                                                                                      |
| `buildFormDiff(def, baseline, current)`                               | `{ isDirty, changes, patch }` for `client.update({ id, ...patch })`, with `$cas` when the type has a version. Takes containers. The result points into your data: pass `deepClone(formData)` if the user goes on typing                                                                                                                                             |
| `buildFormRebase(def, baseline, current, upstream, { conflict })`     | puts the user's edits onto a newer record: `{ next, baseline, conflicts, reapplied }`; go on with this `baseline`                                                                                                                                                                                                                                                   |
| `fieldOf(def, "shipTo.city")`                                         | one field by its path, for a layout of your own                                                                                                                                                                                                                                                                                                                     |
| `getByPath`, `setByPath`                                              | take the container; the path begins inside the record: `"lines.0.pieces"`                                                                                                                                                                                                                                                                                           |
| `getDeclaredFormActions(def)`                                         | `{ id, withData }[]`                                                                                                                                                                                                                                                                                                                                                |
| `setDefaultOptionalMode("technical")`                                 | all forms show "Not set" for optional fields; default `"business"`                                                                                                                                                                                                                                                                                                  |
| `setDefaultValidatorPlugins([...getDefaultValidatorPlugins(), mine])` | it replaces the list, so spread the old one, after `installDynamicResolver()`                                                                                                                                                                                                                                                                                       |

## Read a field, show a value

```ts
import { displayValue, formatDecimalForDisplay, getFieldMeta, toDate } from "@atscript/ui";

displayValue({ options: [{ key: "open", label: "Open" }] }, "open"); // "Open"
formatDecimalForDisplay({ value: "1234.5", currency: "EUR", locale: "en-US" }); // "€1,234.50"
toDate("2026-10-05"); // { date, dateOnly: true }
```

- `displayValue(holder, value, { valueText, siblingText, t })`: label of the option, else Yes / No, else the code with its text; `undefined`: show the value as it is. The text of a dictionary comes from `valueHelpText(column.valueHelpInfo, value)`, which loads and answers `undefined` until then: `onValueHelpTexts(listener)` tells when.
- `toDate()` with `dateOnly: true` → format with `timeZone: "UTC"`, else some users see the day before.
- `formatDecimalForDisplay` never cuts money. `resolveMeasurement(column, path, read, locale)` gives `{ currency, unit, scale, shownScale, minorDigits }` of a number.
- Amounts in cents: `toMainUnit(1999, 2)` → `"19.99"`, `toSmallestUnit("19.99", 2)` → `"1999"`, with the digits from `currencyDigits("EUR")`. `serverErrors(errors, { type, data })` words the errors of a server in the main unit, and names the labels of a unique key or a missing reference.
- `parseDecimalInput("1.234,56", "de")` → `"1234.56"`, or `null`.
- An option writes `optionValue(option)`, not `optKey(option)`: the key is always a text.
- `getFieldMeta(field.prop, "shop.color")` reads any annotation, also one of your own; `fieldText(field.prop, META_LABEL, t)` a translated text; `resolveFieldProp(prop, UI_FORM_FN_HINT, UI_FORM_HINT, { v, data, context })` one that may be a function.
- Constants for the keys: capitals, `_` for a dot and before a capital: `UI_FORM_GRID_COL_SPAN`.

A dictionary of your own picker: `valueHelpSource(field.valueHelpInfo)` with `resolve()`, `search({ text, filter: info.filter, limit })` (the filter of the binding is **not** added for you) and `pages()`; rows get their texts from `valueHelpRowText()`.

## Tables and routes

`getMetaTableDef(getMetaEntry("/api/orders"))` resolves to the `TableDef`: `columns`, `crud`, `actions`, `versionColumn`, `primaryKeys`, `preferredId`. `buildModelRoutes(models)`: [annotations.md](annotations.md#uinav-model-level-navigation).
