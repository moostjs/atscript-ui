---
description: Reference of all annotations that a form reads - labels, rules, layout, choices, actions, functions, references, and what a form does with the annotations of the database.
---

# Form Annotations

All annotations that a form reads, one line for each, with a link to the page that explains it. The column "Above" says where an annotation may stand:

- **field:** a field of an interface
- **type:** a type with a name, `export type Status = …`. Every field of this type gets it.
- **interface:** the interface itself. For most, that is the form as a whole.

An annotation of the field [wins over](https://atscript.dev/packages/typescript/merge-rules#which-value-counts) the one of its type. A function (`@ui.form.fn.*`) wins over the fixed value. The annotations of tables are in [Table Annotations](/tables/annotations).

## Texts {#display}

| Annotation                               | Above                  | What it does                                                                                     | More                                                         |
| ---------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| `@meta.label 'Note'`                     | field, type, interface | the label of the field, the title of the section or the form. Without it, a field shows its name | [Your First Form](./hello-world)                             |
| `@meta.description 'For the driver'`     | field, type, interface | a text below the label or the title                                                              | [Your First Form](./hello-world)                             |
| `@ui.form.placeholder 'Ring twice'`      | field, type            | the grey text in an empty input                                                                  | [Your First Form](./hello-world)                             |
| `@ui.form.hint 'At most 200 letters'`    | field, type            | a text below the input. An error takes its place                                                 | [Errors](./errors#where-an-error-shows)                      |
| `@ui.form.submit.text 'Place the order'` | interface, type        | the text of the submit button                                                                    | [The submit button](./actions#customising-the-submit-button) |
| `@ui.form.submit.hidden`                 | interface, type        | the form has no submit button, and Enter does not submit it                                      | [No submit button](./actions#no-submit-button)               |
| `@ui.form.label.singular 'line'`         | field, type            | the name of one item of a list: "Add line"                                                       | [Arrays](./arrays#button-texts)                              |
| `@ui.array.add.label 'New line'`         | field                  | the whole text of the add button                                                                 | [Arrays](./arrays#button-texts)                              |
| `@ui.array.remove.label 'Take back'`     | field                  | the name of the remove button                                                                    | [Arrays](./arrays#button-texts)                              |

## Values and rules {#expect-validation}

| Annotation                                          | Above                  | What it does                                                                                                                           | More                                                             |
| --------------------------------------------------- | ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| `@meta.default 'open'`                              | field, type            | the start value, always written as a text. The text of a `ui.paragraph`                                                                | [Start values](./hello-world#start-values)                       |
| `@meta.required 'Which product?'`                   | field, type            | an empty text is refused, a checkbox has to be ticked. Only for texts and booleans. The message can be left out                        | [Required fields](./validation#a-required-field-left-empty)      |
| `@expect.message 'When is it due?'`                 | field, type            | the message for a missing value, or one of a wrong type                                                                                | [Required fields](./validation#a-required-field-left-empty)      |
| `@expect.min 1, 'At least one'`                     | field, type            | the smallest number. For `number` only. The message can be left out, here and below                                                    | [Limits](./validation#limits-of-numbers)                         |
| `@expect.max 99`                                    | field, type            | the largest number                                                                                                                     | [Limits](./validation#limits-of-numbers)                         |
| `@expect.exclusiveMin 0`                            | field, type            | larger than this number                                                                                                                | [Limits](./validation#limits-of-numbers)                         |
| `@expect.exclusiveMax 100`                          | field, type            | smaller than this number                                                                                                               | [Limits](./validation#limits-of-numbers)                         |
| `@expect.int`                                       | field, type            | whole numbers only. `number.int` has it already                                                                                        | [Field Types](./field-types)                                     |
| `@expect.minLength 1, 'Add a line'`                 | field, type            | the smallest length of a text, or number of items. In a list it locks "Remove"                                                         | [Arrays](./arrays#how-many-items)                                |
| `@expect.maxLength 200, 'Too long'`                 | field, type            | the largest length of a text, or number of items. In a list it locks "Add"                                                             | [Arrays](./arrays#how-many-items)                                |
| `@expect.pattern '^[A-Z]{2}$', '', 'Two capitals'`  | field, type            | a regular expression for a text, its flags, the message. Can be repeated                                                               | [Limits and patterns](./validation#limits-and-patterns)          |
| `@expect.array.uniqueItems`                         | field                  | no value twice in a list                                                                                                               | [Tags](./choices#tags)                                           |
| `@expect.array.key`                                 | field, type            | the field that names a line of a list, so that a save sends only the changed lines                                                     | [Lists in the patch](./patch-rules#lists)                        |
| `@normalize.trim`                                   | field, type            | no spaces around the text, before the rules and the submit                                                                             | [Spaces and capitals](./validation#normalized-before-validation) |
| `@normalize.lowercase`                              | field, type            | small letters, likewise                                                                                                                | [Spaces and capitals](./validation#normalized-before-validation) |
| `@normalize.uppercase`                              | field, type            | capital letters, likewise                                                                                                              | [Spaces and capitals](./validation#normalized-before-validation) |
| `@ui.form.validate '(v) => v > 0 \|\| "Too small"'` | field, interface, type | a rule of your own: a function that returns `true` or the message. Can be repeated. Above the interface it is a rule of the whole form | [Your own rule](./validation#your-own-rule)                      |

`@expect.minKeys` and `@expect.maxKeys` are checked too, for objects with free names. A form has no input for these. All rules of Atscript are in its [reference](https://atscript.dev/packages/typescript/annotations-reference#validation-annotations-expect).

`@meta.sensitive`, `@meta.example` and `@meta.documentation` change nothing in a form: they are for [other uses of the type](https://atscript.dev/packages/typescript/annotations-reference#meta-annotations-meta). For a password take `@ui.form.type 'password'`.

## Behaviour {#behaviour}

| Annotation                          | Above       | What it does                                                                                                                                          | More                                                                                       |
| ----------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| `@ui.form.hidden`                   | field, type | the field is not shown. It keeps its value and is still checked                                                                                       | [Hidden fields](./errors#errors-of-hidden-fields)                                          |
| `@meta.readonly`                    | field, type | the user cannot change it. It is still checked and sent                                                                                               | [Fields that are only read](./optional-fields#read-only)                                   |
| `@ui.form.disabled`                 | field, type | the same, greyed out. Locks the button of an action                                                                                                   | [Fields that are only read](./optional-fields#read-only)                                   |
| `@ui.form.optionalMode 'technical'` | field       | how an optional field looks: `'business'`, a plain input, or `'technical'`, with "Not set". For single values                                         | [Show "Not set"](./optional-fields#technical-mode-the-tri-state)                           |
| `@ui.form.autocomplete 'email'`     | field, type | what the browser may fill in. `'one-time-code'` for a code from an email, an SMS or an app, `'username webauthn'` for [passkeys](./passkeys#autofill) | [MDN](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Attributes/autocomplete) |

## Layout {#layout}

| Annotation                           | Above                  | What it does                                                                                                        | More                                                        |
| ------------------------------------ | ---------------------- | ------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| `@ui.form.order 10`                  | field, type            | the place among the other fields, smaller first. Fields without it come last, in the order of the type              | [below](#order)                                             |
| `@ui.form.grid.colSpan 'half', '12'` | field, type            | the width: `'1'` to `'12'`, `'full'`, `'half'`, `'third'`. The second one is for a narrow form, and can be left out | [Grid Layout](./grid-layout)                                |
| `@ui.form.grid.rowSpan '2', '1'`     | field, type            | the height in rows: `'1'` to `'6'`. The second one is for a narrow form, and can be left out                        | [Higher fields](./grid-layout#higher-fields)                |
| `@ui.form.pushDown`                  | field, type            | below the submit button                                                                                             | [Place the button](./actions#place-the-button)              |
| `@ui.form.classes 'wide marked'`     | field, type, interface | CSS classes for the field. Can be repeated                                                                          | [Styles](/styling/)                                         |
| `@ui.form.styles 'opacity: 0.8'`     | field, type, interface | CSS for the field. Can be repeated                                                                                  | [Styles](/styling/)                                         |
| `@ui.form.attr 'rows', '6'`          | field, type            | a prop for the component of the field: a name and a text. Can be repeated                                           | [What the control has to do](./custom-components#the-props) |

### The order of fields {#order}

An interface that extends another one shows the inherited fields first. To put a field of its own before them, give it a `@ui.form.order` and leave the others without one.

## Which input {#component-swap}

| Annotation                    | Above                  | What it does                                                    | More                                                   |
| ----------------------------- | ---------------------- | --------------------------------------------------------------- | ------------------------------------------------------ |
| `@ui.form.type 'textarea'`    | field, type            | another one of our inputs                                       | [Take another input](./field-types#take-another-input) |
| `@ui.type 'textarea'`         | field, type            | the same for forms and tables. In a form, `@ui.form.type` wins  | [Take another input](./field-types#take-another-input) |
| `@ui.form.component 'ribbon'` | field, interface, type | your own component, by its name in the `components` of the form | [One field](./customization#one-field)                 |

### Before and after an input {#adornments}

For texts and numbers:

| Annotation                           | Above       | What it does                                                 | More                                      |
| ------------------------------------ | ----------- | ------------------------------------------------------------ | ----------------------------------------- |
| `@ui.form.prefix '+31'`              | field, type | a text before the input. It wins over the sign of a currency | [Numbers, Currencies and Units](./locale) |
| `@ui.form.prefix.ref 'country'`      | field, type | the same, with the value of another field of this object     | [Numbers, Currencies and Units](./locale) |
| `@ui.form.prefix.icon 'i-as-search'` | field, type | an icon before the input: a CSS class                        | [Icons](/styling/icons#icons-in-types)    |
| `@ui.form.suffix 'per box'`          | field, type | a text after the input. It wins over a unit                  | [Numbers, Currencies and Units](./locale) |
| `@ui.form.suffix.ref 'packing'`      | field, type | the same, with the value of another field of this object     | [Numbers, Currencies and Units](./locale) |
| `@ui.form.suffix.icon 'i-as-check'`  | field, type | an icon after the input                                      | [Icons](/styling/icons#icons-in-types)    |

### Choices {#choice-fields}

| Annotation                                | Above       | What it does                                                                                                                                                                                     | More                                                                           |
| ----------------------------------------- | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------ |
| `@ui.literalLabel 'open', 'Open'`         | field, type | the label of one value of the type, in forms and tables. Can be repeated. For a `boolean`, `'true'` and `'false'`. A third argument is [a sentence below a radio button](./choices#descriptions) | [Labels](./choices#labels)                                                     |
| `@ui.form.options 'In the morning', 'am'` | field, type | one option: the label, then the value. Without the value, the label is the value. Can be repeated                                                                                                | [Options that are not in the type](./choices#options-that-are-not-in-the-type) |

### Actions {#actions}

| Annotation                                       | Above       | What it does                                                                         | More                                                          |
| ------------------------------------------------ | ----------- | ------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| `@ui.form.action 'save-draft', 'Save for later'` | field, type | a button: the name of the action, then the text. Without the text it shows the label | [Actions](./actions)                                          |
| `@ui.form.attr 'align', 'center'`                | field, type | the place of the button of a `ui.action`. With `'text'`, a text before it            | [Text and alignment](./actions#alt-action-text-and-alignment) |

In a workflow, `@wf.action.withData` sends the data with an action and `@wf.context.pass` lets the form read a value of the server. They are in [Workflows](/workflows/actions).

## Functions {#ui-form-fn-dynamic-ui-config}

A function is written as a text. Above a field it gets `(v, data, context, entry, t)`, above the interface of a form `(data, context, t)`. [What they hold](./dynamic-fields#scope-passed-to-every-function).

::: warning Install the functions first
Without [`installDynamicResolver()`](./dynamic-fields#install-the-resolver) all of them, and `@ui.form.validate`, do nothing, without a message.
:::

| Annotation                                                          | Above                  | Returns                                                                                                     | In place of              |
| ------------------------------------------------------------------- | ---------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------ |
| `@ui.form.fn.hidden '(v, data) => !data.gift'`                      | field, type            | `true` hides the field                                                                                      | `@ui.form.hidden`        |
| `@ui.form.fn.disabled '(v, data) => data.paid'`                     | field, type            | `true` locks it                                                                                             | `@ui.form.disabled`      |
| `@ui.form.fn.readonly '(v, data) => data.paid'`                     | field, type            | `true` makes it read-only                                                                                   | `@meta.readonly`         |
| `@ui.form.fn.value '(v, data) => data.price * data.pieces'`         | field, type            | the [value](./dynamic-fields#computed-values): the start value, or at each change if the field is read-only | `@meta.default`          |
| `@ui.form.fn.options '(v, data) => data.fast ? ["air"] : ["road"]'` | field, type            | a list of texts or of `{ key, label }`                                                                      | `@ui.form.options`       |
| `@ui.form.fn.label '(v, data) => data.kind'`                        | field, type            | the label, or the title of a section                                                                        | `@meta.label`            |
| `@ui.form.fn.description '(v, data) => data.kind'`                  | field, interface, type | the description                                                                                             | `@meta.description`      |
| `@ui.form.fn.hint '(v) => v + " letters"'`                          | field, type            | the hint                                                                                                    | `@ui.form.hint`          |
| `@ui.form.fn.placeholder '(v, data) => data.kind'`                  | field, type            | the placeholder                                                                                             | `@ui.form.placeholder`   |
| `@ui.form.fn.classes '(v) => ({ late: v > 3 })'`                    | field, type            | a text, or an object with `true` for each class that is on. Added to the fixed ones                         | –                        |
| `@ui.form.fn.styles '(v) => ({ color: v > 3 ? "red" : "" })'`       | field, type            | a text, or an object. Added to the fixed ones                                                               | –                        |
| `@ui.form.fn.attr 'rows', '(v, data) => data.long ? 6 : 2'`         | field, type            | the value of one prop, whose name comes first. Can be repeated                                              | `@ui.form.attr`          |
| `@ui.form.fn.title '(data) => "Order of " + data.name'`             | interface, type        | the title of the form or the section                                                                        | `@meta.label`            |
| `@ui.form.fn.submit.text '(data) => data.paid ? "Save" : "Pay"'`    | interface, type        | the text of the submit button                                                                               | `@ui.form.submit.text`   |
| `@ui.form.fn.submit.disabled '(data) => !data.product'`             | interface, type        | `true` locks the submit button                                                                              | –                        |
| `@ui.form.fn.submit.hidden '(data) => !data.product'`               | interface, type        | `true` leaves the submit button out                                                                         | `@ui.form.submit.hidden` |

## References {#foreign-keys-asref-value-help}

These make a field a list to pick from, or say how a picked code is shown:

| Annotation                                    | Above       | What it does                                                                               | More                                                                                          |
| --------------------------------------------- | ----------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| `@db.rel.FK`                                  | field       | the field holds the key of another table, `customerId: Customer.id`, and gets a picker     | [Pick a Record](./references)                                                                 |
| `@db.http.path '/api/customers'`              | interface   | above the other table: where the picker reads it                                           | [Pick a Record](./references)                                                                 |
| `@ui.valueHelp City, 'code', 'active = true'` | field, type | a picker without a foreign key: the table, its field, and a condition that can be left out | [Pick from a Dictionary](./reference-bindings)                                                |
| `@ui.valueHelp.fill 'cityName', 'name'`       | field       | a pick also fills this field of the form, with that field of the row. Can be repeated      | [Fill other fields](./reference-bindings#a-pick-fills-other-fields-ui-valuehelp-fill)         |
| `@ui.valueHelp.column 'name'`                 | field       | a column of the picker dialog. Can be repeated                                             | [The columns](./reference-lists#dialog-columns-ui-valuehelp-column)                           |
| `@ui.valueHelp.label 'name', 'text'`          | field       | another field as the text of the code, and the arrangement                                 | [Another text for one field](./reference-texts#another-field-as-the-label-ui-valuehelp-label) |
| `@ui.valueLabel 'cityName', 'keyText'`        | field       | the text of the code stands in this field of the form                                      | [A text that the row keeps](./reference-texts#a-code-with-a-text-of-the-row-ui-valuelabel)    |

The arrangement can be left out: `'textKey'` is "Berlin (BER)", `'keyText'` is "BER (Berlin)", and `'text'` is "Berlin".

These stand in the **other** table, the one to pick from:

| Annotation                 | Above            | What it does                                                      | More                                                                                 |
| -------------------------- | ---------------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `@ui.dict.label 'textKey'` | field            | the text of a record. The arrangement can be left out             | [The label of the other table](./reference-texts#a-code-with-its-text-ui-dict-label) |
| `@meta.id`                 | field            | the key of a record: what the picker stores                       | [Pick a Record](./references)                                                        |
| `@ui.dict.descr`           | field            | a second, smaller text in the list                                | [What else the list shows](./reference-texts#controlling-display-with-ui-dict)       |
| `@ui.dict.attr`            | field            | one more column in the picker dialog and in the filters of tables | [What else the list shows](./reference-texts#controlling-display-with-ui-dict)       |
| `@ui.dict.filterable`      | field            | the user can filter by it in the dialog                           | [Dictionaries](https://db.atscript.dev/http/dictionaries#hints)                      |
| `@ui.dict.sortable`        | field            | the user can sort by it in the dialog                             | [Dictionaries](https://db.atscript.dev/http/dictionaries#hints)                      |
| `@ui.dict.searchable`      | field, interface | the search looks into it. Above the interface: into all texts     | [Dictionaries](https://db.atscript.dev/http/dictionaries#hints)                      |

`@ui.valueHelp.distinct` is for [filters of tables](/tables/filter-pickers#distinct-values). A form does not read it.

## Annotations of the database {#db-annotations-cross-cutting}

A form on the type of a table reads these too. They belong to [Atscript DB](https://db.atscript.dev/adapters/annotations), and all stand above a field:

| Annotation                                  | What the form does with it                                                                                                      | More                                                                          |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `@db.amount.currency 'EUR'`                 | shows the sign of the currency, and as many digits as it has                                                                    | [Money](./locale#money)                                                       |
| `@db.amount.currency.ref 'currency'`        | the same, with the currency in another field                                                                                    | [The currency from another field](./locale#the-currency-from-another-field)   |
| `@db.amount.minor 'EUR'`                    | for an amount stored in cents: shows and takes `19.99`, stores `1999`. For another number of digits: `'BTC', 8`                 | [Amounts in cents](./locale#cents)                                            |
| `@db.amount.minor.ref 'currency'`           | the same, with the currency in another field. The digits may follow here too                                                    | [The currency from another field](./locale#the-currency-from-another-field)   |
| `@db.unit 'kg'`                             | shows the unit                                                                                                                  | [Units](./locale#units)                                                       |
| `@db.unit.ref 'unit'`                       | the same, with the unit in another field                                                                                        | [Units](./locale#units)                                                       |
| `@db.column.precision 10, 2`                | the second number is the number of digits after the point                                                                       | [Digits](./locale#digits)                                                     |
| `@db.default 'open'`                        | optional in the form for a new record: the database fills it. `@db.default.increment`, `.uuid`, `.now` and `.store` do the same | [Fields that the database fills](./optional-fields#fields-the-database-fills) |
| `@db.onUpdate.now`                          | read-only in the form for a stored record, and never sent there. `@db.onUpdate.inc` too                                         | [Fields that are only read](./optional-fields#read-only)                      |
| `@db.writable.create`                       | read-only in the form for a stored record                                                                                       | [Fields that are only read](./optional-fields#read-only)                      |
| `@db.writable.update`                       | read-only in the form for a new record                                                                                          | [Fields that are only read](./optional-fields#read-only)                      |
| `@db.column.derived`                        | read-only, and never sent. So is a field with `@db.compute` or `@db.compute.host`                                               | [Fields that are only read](./optional-fields#read-only)                      |
| `@db.column.version`                        | the number that notices a second user. `@db.column.version.token` is one that the user cannot guess                             | [Notice a second user](./saving-edits#optimistic-concurrency-cas)             |
| `@db.writeOnly`                             | a stored secret: the input starts empty, and left empty it keeps the secret                                                     | [Secrets](./patch-rules#write-only-fields)                                    |
| `@db.json`                                  | a list or an object that is sent whole. `@db.encrypted` too                                                                     | [Lists](./patch-rules#lists)                                                  |
| `@db.patch.strategy 'merge'`                | only the changed fields of an object are sent                                                                                   | [Objects](./patch-rules#nested-objects)                                       |
| `@db.rel.to`, `@db.rel.from`, `@db.rel.via` | rows of other tables, left out of the form unless the field has an annotation of the form                                       | [Related rows](./nested-objects#related-rows)                                 |

## A field that refers to another one {#by-reference}

`email: Customer.email` [takes over](https://atscript.dev/packages/typescript/type-paths#what-comes-along) most annotations of `Customer.email`, and those that you write at the field win. These are **not** taken over, so repeat the ones that you need:

- `@meta.required`, `@meta.readonly`, `@meta.default`
- `@ui.form.hidden`, `@ui.form.disabled`, `@ui.form.order`, `@ui.form.optionalMode`
- `@ui.form.prefix.ref`, `@ui.form.suffix.ref`, `@ui.valueHelp.fill`, `@ui.valueLabel`, all `@ui.dict.*`
- all `@db.*` except `@db.amount.currency 'EUR'`, `@db.amount.minor 'EUR'` and `@db.unit 'kg'`. What this means for a save is in [What the Patch Holds](./patch-rules#by-reference).
- the `.ref` forms of these three, because the field that they name may be missing here. Without `@db.amount.minor.ref 'currency'` the form shows `1999` in place of €19.99, so write it again
