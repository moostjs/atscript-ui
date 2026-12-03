import { Author, ErrorCode } from './value-help-target'

@meta.label 'Tag'
type MarkerTag = {
    name: string
}

/// Fields of every input kind, required and optional — drives `isFieldRequired`
/// (the required marker follows the validator, since 0.1.208).
export interface RequiredMarker {
    title: string

    @meta.required
    name: string

    email: string.email

    @expect.pattern '^[A-Z]+$'
    code: string

    @ui.form.type 'textarea'
    memo: string

    pages: number

    price: decimal

    seq: long

    @ui.form.type 'date'
    due: string

    at: number.timestamp

    status: 'open' | 'closed'

    active: boolean

    @meta.required
    agreed: boolean

    @db.rel.FK 'author'
    authorId: Author.id

    @db.rel.FK 'error'
    errorCode: ErrorCode.code

    note?: string

    @meta.required
    country?: string

    qty?: number

    flag?: boolean

    @meta.readonly
    shown: number

    hint: ui.paragraph

    tags: string[]

    @expect.minLength 1
    labels: string[]

    @expect.minLength 1
    extras?: string[]

    tag: MarkerTag

    pair: [string, number]

    either: string | number

    @meta.required
    remark: string | null

    maybe?: string | number
}
