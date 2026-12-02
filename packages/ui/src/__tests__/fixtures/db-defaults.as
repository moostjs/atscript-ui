/// A row whose fields the database fills when an insert leaves them out
/// (`@db.default*`): a create form offers them as optional fields.
/// `ID` is a hidden key, `title` an ordinary required field, `source` a
/// database default with a form default of its own (`@meta.default`).
export interface DbdTicket {
    @meta.id
    @db.default.uuid
    @ui.form.hidden
    ID: string.uuid

    @meta.required
    title: string

    @db.default.now
    createdAt: number.timestamp

    @db.default 'x'
    code: string

    @db.default 'normal'
    priority: 'low' | 'normal' | 'high'

    @db.default true
    active: boolean

    @meta.default 'web'
    @db.default 'api'
    source: string
}

/// An auto-increment number key.
export interface DbdCounter {
    @meta.id
    @db.default.increment
    id: number

    @meta.required
    name: string
}
