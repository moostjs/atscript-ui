import { Author, ErrorCode } from './value-help-target'

/// A table with no `@db.http.path`: a foreign key to it has no value help (a text input).
export interface PlainCat {
    @meta.id
    id: string
}

@meta.label 'Address'
type OptionalAddress = {
    city: string
}

/// Optional fields of every kind, plus required ones — drives `resolveOptionalMode`
/// and `emptiedValue` (business / technical optional fields, since 0.1.205).
export interface OptionalScalars {
    note?: string

    @ui.form.type 'textarea'
    memo?: string

    @ui.form.type 'password'
    @db.writeOnly
    secret?: string

    @expect.pattern '^[A-Z]+$'
    code?: string

    email?: string.email

    @expect.minLength 1
    nick?: string

    @meta.required
    country?: string

    qty?: number

    price?: decimal

    @ui.form.type 'date'
    due?: string

    status?: 'open' | 'closed'

    active?: boolean

    @db.rel.FK 'author'
    authorId?: Author.id

    @db.rel.FK 'error'
    errorCode?: ErrorCode.code

    @db.rel.FK 'cat'
    catId?: PlainCat.id

    @ui.form.optionalMode 'technical'
    techNote?: string

    @ui.form.optionalMode 'business'
    bizNote?: string

    tags?: string[]

    address?: OptionalAddress

    pair?: [string, number]

    either?: string | number

    maybe?: string | null

    title: string

    pages: number

    @db.rel.FK 'reqAuthor'
    reqAuthor: Author.id

    @db.rel.FK 'reqError'
    reqCode: ErrorCode.code
}

/// A required foreign key without value help.
export interface RequiredPlainCat {
    @db.rel.FK 'cat'
    catId: PlainCat.id
}
