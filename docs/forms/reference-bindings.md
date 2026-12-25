---
description: Offer the values of another table for a field without a foreign key, show only those that fit the other fields of the form, and let a pick fill more fields, such as the zip code of a city.
---

# Pick from a Dictionary

A country, a city, a color: the values are in a table, but your column holds only a text, and the database should not enforce anything. `@ui.valueHelp` gives such a field the same list as [a foreign key](./references). It can also show only the entries that fit the rest of the form, and fill other fields after a pick.

## Bind a field to a table {#binding-without-a-foreign-key-ui-valuehelp}

```atscript
// src/places.as
@meta.label 'Country'
@db.table 'countries'
@db.http.path '/api/countries'
export interface Country {
    @meta.id
    code: string

    @ui.dict.label
    name: string
}

@meta.label 'City'
@db.table 'cities'
@db.http.path '/api/cities'
export interface City {
    @meta.id
    @db.default.increment
    id: number

    @ui.dict.label
    name: string

    country: string

    zip: string

    active: boolean
}
```

```atscript
// src/ship-to.as
import { City, Country } from './places'

export interface ShipTo {
    @meta.label 'Country'
    @meta.required 'Pick a country'
    @ui.valueHelp Country, 'code' // [!code highlight]
    country: string

    @meta.label 'Street'
    @meta.required 'Which street?'
    street: string
}
```

The first argument is the table with the values, the second the field that is stored. Its type has to be that of your field. As with a foreign key, the table needs a controller, and a type that you import needs [`@db.http.path`](./references#the-annotations) there.

- **The server checks nothing here.** A client can store any text. If only values of the table are allowed, use a [foreign key](https://db.atscript.dev/relations/foreign-keys) or [a rule on the server](https://db.atscript.dev/http/write-rules).
- **Add `@meta.required`** when the field must not stay empty. Without it the × leaves `""` in a required text, and that is a valid text.
- With `@db.rel.FK` on the same field, `@ui.valueHelp` wins: the database keeps its foreign key, and the list comes from the other table.

## Show only a part of the table

A third argument is a [condition](https://db.atscript.dev/api/query-expressions), between backticks. It is added to every search:

```atscript
import { City } from './places'

export interface Pickup {
    @meta.label 'City'
    @ui.valueHelp City, 'id', `country = 'DE' and active = true` // [!code highlight]
    cityId?: number
}
```

::: warning The condition is for comfort, not for safety
The browser sends it, so a user can read the table without it. What a user must not see, the [controller of the table](https://db.atscript.dev/http/row-access) has to hide.
:::

## Depend on another field of the form {#values-of-the-form-narrow-the-picker}

Compare with a field of your own type, and the list follows it. Here it has only the cities of the chosen country:

```atscript
import { City, Country } from './places'

export interface ShipTo {
    @meta.label 'Country'
    @ui.valueHelp Country, 'code'
    country?: string

    @meta.label 'City'
    @ui.valueHelp City, 'id', `country = ShipTo.country and active = true` // [!code highlight]
    cityId?: number
}
```

`country` on the left is the field of `City`, `ShipTo.country` the one of the form.

- **While the country is empty, the condition is left out**, and the list shows the cities of all countries.
- **A city that is picked already stays** when the user changes the country afterwards. The form then holds a German country with a Spanish city, and submits it. Compare the two on the server.
- Such a condition can only stand on its own or be joined with `and`, and it only knows `=`. Its field has to be a single value next to the bound one, in the same interface.
- The filters of a table do not know the values of a form: there the list shows all cities.

## Fill other fields {#a-pick-fills-other-fields-ui-valuehelp-fill}

The user picks a city, and the zip code and the country are there too:

```atscript
import { City, Country } from './places'

export interface ShipTo {
    @meta.label 'Country'
    @ui.valueHelp Country, 'code'
    country?: string

    @meta.label 'City'
    @ui.valueHelp City, 'id', `country = ShipTo.country`
    @ui.valueHelp.fill 'zip', 'zip' // [!code highlight]
    @ui.valueHelp.fill 'country', 'country' // [!code highlight]
    cityId?: number

    @meta.label 'Zip code'
    zip?: string
}
```

The first name is the field of the form, the second the field of the picked row. The types have to match. It works with a foreign key too.

- **Each pick overwrites** the fields, also a value that the user has typed there.
- A filled field counts as edited: it is validated, marked as changed and saved.
- **A read-only field is filled too.** So `@meta.readonly` is right for a price that the user may see but not change. But a client can still send another price: read it again on the server before you use it.
- When the row does not have a field, its target keeps its value, unless the pick before has filled it: then it is emptied. A field that is there and empty empties the target.
- A field that is computed by the server is never filled.
- A fill does not start the fills of another field.

::: warning When some users may not read a field
The form asks for these fields together with the list. If the server [hides one of them](https://db.atscript.dev/http/field-access), also [take it out of `/meta`](https://db.atscript.dev/http/meta-hooks#applymetaoverlay): the form then does not ask for it, and a pick does not fill its target. The value of the record stays there, although it belongs to the reference that was picked before. Otherwise the server refuses the whole list to these users.

A value that is filled into a hidden field of the form still arrives in the browser.
:::

### When the field is emptied {#clearing-filled-fields}

The × also empties what the last pick has filled, but only a field that still holds the filled value. It keeps a value that the user has changed since, and it keeps a field that the list depends on, here the country.

After a stored record is loaded, there was no pick yet: the × empties the city alone.

## Next steps

- [Dropdowns and Picker Dialogs](./reference-lists): a select for a short list, a table for a long one.
- [Codes with a Text](./reference-texts): show "Berlin" where the field holds `17`.
- [Value Help](https://db.atscript.dev/adapters/value-help): the same annotations in the filters of a table, and views as a source.
- [Dynamic Fields](./dynamic-fields): hide a field, or compute its value.
