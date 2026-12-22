export interface DefaultsForm {
    @meta.default 'Alice'
    name: string
}

export interface MultiFieldForm {
    name: string
    age: number
}

export interface VersionedForm {
    name: string

    @db.column.version
    version: number
}
