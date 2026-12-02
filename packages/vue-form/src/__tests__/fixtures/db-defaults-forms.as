/// A row whose hidden key and `code` the database fills when an insert leaves
/// them out: a create form leaves them out unless the user fills them.
export interface DbdCreateTicket {
    @meta.id
    @db.default.uuid
    @ui.form.hidden
    ID: string.uuid

    @meta.label 'Title'
    @meta.required
    title: string

    @meta.label 'Code'
    @db.default 'x'
    code: string
}

/// An auto-increment number key, shown.
export interface DbdCreateCounter {
    @meta.id
    @meta.label 'Id'
    @db.default.increment
    id: number

    @meta.label 'Name'
    name: string
}
