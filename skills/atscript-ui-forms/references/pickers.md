# Pick a record: foreign keys and dictionaries

A field that holds the id of another record becomes a list to search in.

## Foreign key

```atscript
// src/customer.as
@meta.label 'Customer'
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
    @meta.id
    @db.default.increment
    id: number

    @ui.dict.label
    name: string

    @ui.dict.descr
    city: string
}
```

```atscript
// src/order.as
import { Customer } from './customer'

@db.table 'orders'
export interface Order {
    @meta.id
    @db.default.increment
    @ui.form.hidden
    id: number

    @meta.label 'Customer'
    @db.rel.FK
    @expect.message 'Pick a customer'
    customerId: Customer.id
}
```

The form needs nothing more. The list reads from the controller of `Customer`, so the server needs one ([server.md](../../atscript-ui/references/server.md)).

- **`@db.http.path` on the other type, as the browser asks for it** (with `/api`). Without it: a plain number input, no message.
- Two references to one type: `@db.rel.FK 'buyer'`, `@db.rel.FK 'payer'`.
- Optional: `customerId?: Customer.id`. With `Customer.id | null` there is no list.
- `customerId: Order.customerId` in another type has the same list.
- A new form starts empty, a required one is refused with `@expect.message`. The × writes the [emptied value](optional-fields.md#what-an-emptied-input-holds); deleting the text does not empty the field. `@meta.default ''` on a text key makes `""` a valid choice.

**What the search finds:** with a text index or `@db.column.searchable` on the fields what the table search finds; else the **beginning** of the label, the description and a text key, whatever the case; a number key only complete. The list has at most 20 rows.

**A picker is no check:** a client can send any id. The database refuses one that does not exist; whether this user may take it is for your write rules. Which rows the list shows is for the controller of the other table.

## Without a foreign key, narrowed, filling other fields

```atscript
import { City, Country } from './places' // two tables, as `Customer` above

export interface ShipTo {
    @meta.label 'Country'
    @meta.required 'Pick a country'
    @ui.valueHelp Country, 'code'
    country: string

    @meta.label 'City'
    @ui.valueHelp City, 'id', `country = ShipTo.country and active = true`
    @ui.valueHelp.fill 'zip', 'zip'
    cityId?: number

    @meta.label 'Zip code'
    zip?: string
}
```

- `@ui.valueHelp Type, 'field that is stored'`. The server checks nothing here. Without `@meta.required` the × leaves a valid `""` in a required text.
- **Condition** (third argument, in backticks): fixed values, and with `=` and `and` fields next to this one, `ShipTo.country`. While that field is empty, its part is left out. **A city picked before stays when the country changes**: compare the two on the server. A user can read the table without the condition.
- **`fill 'field of the form', 'field of the row'`** works with a foreign key too. Each pick overwrites, also what was typed. It writes read-only fields as well: right for a price the user may only see, and the server reads the price again. A field that the row does not have leaves its target alone, an empty one empties it. The × empties what the last pick has filled, unless it was changed since.
- **A column or fill that some users may not read** has to be taken out of `/meta` on the server too, else the whole list is refused to them.

## Other looks

| Want                                         | Do                                                                                                                                                                 |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Dropdown or radio buttons for a short table  | `@ui.form.type 'select'` / `'radio'` at the field. **Above 200 rows it becomes the search list again**                                                             |
| Dialog with a table, filters and "See all"   | `{ ...createDefaultTypes(), ref: AsRefPicker }` as `types`; `AsRefPicker` of `@atscript/vue-table` or `@atscript/react-table`                                      |
| Columns of that dialog                       | `@ui.valueHelp.column 'name'`, all of them, in order                                                                                                               |
| Your own button (scan, map) next to the list | wrap `AsRef`: slots `trailing`, `list-end` (React `renderTrailing`, `renderListEnd`) get `{ selectItem, searchText, scope, close, focus }`; call `selectItem(row)` |
| Your own dialog with the table               | `AsValueHelpDialog` of the table package                                                                                                                           |
| A picker of your own                         | [customization.md](customization.md#pickers)                                                                                                                       |

**Always pick with `selectItem(row)`**: it stores the value, fills the other fields and validates. The row needs the stored field and all that a fill reads.

When one value stands in several rows (a key of two fields, of which you store one), show the second key with `@ui.valueHelp.column`, and store it with a fill.

## Code with its text

`@ui.dict.label` on the other table: forms, cells and exports show `Acme (3)`; `@ui.dict.label 'keyText'` is `3 (Acme)`, `'text'` is `Acme`. Without it the code stands alone. The value stays the code: sorting and filters go by it.

- Another text for one field: `@ui.valueHelp.label 'shortName', 'text'`.
- **The name as it was when the order was made:** `@ui.valueLabel 'customerName'` at the reference, with `@ui.valueHelp.fill 'customerName', 'name'`, and a field `customerName?: string`. The name comes from the browser: let the server store it when others rely on it.
- The code stays alone, without an error, when no row has it, the user may not read the label, the request failed (again after 30 seconds), the table has a key of several fields, or the list depends on other fields and the field does not store the key.

## Requests

- Token or headers: `setDefaultClientFactory((url, options) => new Client(url, { ...options, headers: () => ({ Authorization: … }) }))` once at the start, for forms and tables; one form: `clientFactory`. A function for `headers` is asked before each request. Keep `...options`. A `fetch` of your own passes its second argument on, else a save goes out as `GET`: `fetch: (input, init) => fetch(input, { ...init, credentials: "include" })`.
- After your own code has written to a table that lists read: `invalidateValueHelpCache()` of `@atscript/ui`. The actions of a table do it themselves.
- Table not reachable or not allowed: a plain input with the id. A search that failed: the list says so, Enter sends it again.
