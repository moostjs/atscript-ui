# Optional and empty fields

`note?: string` looks like any other input, without a star. Until the user fills it, it is not in the data and none of its rules run. Optional objects, lists, tuples and unions have an "Add …" button.

**A form for a stored record needs `mode: "edit"`** ([forms.md](forms.md#the-three-parts)). Without it an emptied optional field is only left out, and a save of the whole record keeps the old value.

## What an emptied input holds

| Input                                 | Required                    | Optional, new record | Optional, `mode: "edit"`                |
| ------------------------------------- | --------------------------- | -------------------- | --------------------------------------- |
| text, textarea, password              | `""`                        | not set              | `""`; `null` when the type refuses `""` |
| number, `decimal`, `long`, date, time | `null`                      | not set              | `null`                                  |
| select, by its empty option           | has none                    | not set              | `null`                                  |
| reference, by its ×                   | `null`; `""` for a text key | not set              | `null`                                  |
| checkbox, unticked                    | `false`                     | `false`              | `false`                                 |

- A type refuses `""` with `@meta.required`, a pattern, a format such as `string.email`, or `@expect.minLength 1`.
- `null` in a required field is refused: "Must not be empty".
- An optional checkbox that nobody touched is not set, though it looks unticked.
- **`@db.index.unique` on an optional text takes only one `""`**: add `@expect.minLength 1`, then it empties to `null`.
- A stored `""` that the type refuses becomes empty when the record is loaded. That is no change.
- `phone?: string` with `@meta.required`: may be missing in a new record, but a stored one can only be changed, not cleared.
- A component of your own writes `emptiedValue`.

## Fields that the database fills

In a form for a **new** record a field with `@db.default`, `.increment`, `.uuid`, `.now` or `.store` is optional, also without `?`, and starts empty. In a form for a stored record it is as required as its type says.

**The form does not show the default**: a checkbox with `@db.default true` starts unticked and is stored as `true`. Give the form the same value:

```atscript
@meta.label 'Send a receipt'
@db.default true
@meta.default 'true'
receipt: boolean
```

Inside a tuple and a union of several types the database fills nothing.

## The star

A field has a star when the form would refuse it empty: required numbers, dates, selects, references; texts with `@meta.required`, a pattern, a format or a minimum length; lists with `@expect.minLength 1`. **None** for a plain required text, a checkbox without `@meta.required`, locked fields, and for a rule in `@ui.form.validate`.

## Read-only fields

`@meta.readonly`, `@ui.form.disabled` (greyed out), or their [functions](dynamic-fields.md). Everything inside a locked object, list or union is locked too, "Add" and "Remove" included.

- **Still checked and sent.** An empty one with `@meta.required`, or a required number without a default, refuses every submit, and the user cannot help it: make it optional, or give it a default.
- Never sent, shown read-only: computed fields (`@db.column.derived`, `@db.compute`, `@db.compute.host`), with `mode: "edit"` also `@db.onUpdate.now` / `.inc` and `@db.writable.create`; in a new record `@db.writable.update`; with `metaFields` everything that `/meta` marks as read-only for this user.
- `@db.column.version` is not shown. It stays in the data and goes along as `$cas`.

**Secrets:** a `@db.writeOnly` field never comes back from the server, so its input starts empty. Left empty in a form for a stored record it keeps the stored value, also when it is required. Do not put one into a row of a list. Never log patches or lists of changes: they hold what was typed.

## "Not set"

For settings where "not set" and "empty" both mean something. One field: `@ui.form.optionalMode 'technical'` (single optional values only). One form: the prop `optionalMode="technical"`. The app: `setDefaultOptionalMode("technical")` once at the start. The field wins over the form, the form over the app; workflows and action dialogs have no prop.

- A click on "Not set" shows the input. A number or date left empty is "Not set" again; a text holds `""` from the click on; a select takes its first option.
- An emptied field is not set, also with `mode: "edit"`. A checkbox has a third state.
