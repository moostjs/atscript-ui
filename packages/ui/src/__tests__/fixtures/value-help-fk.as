import { Author, Category, Orphan, NumericOnly, ErrorCode, Issue, IssueReport, PlainNote } from './value-help-target'

/// Form with FK field pointing to Author (full dict annotations)
export interface BookForm {
    title: string
    @db.rel.FK
    authorId: Author.id
}

/// Form with FK field pointing to Category (auto-inferred label)
export interface ArticleForm {
    name: string
    @db.rel.FK
    categoryId: Category.id
}

/// Form with FK field pointing to Orphan (no @db.http.path)
export interface OrphanRefForm {
    @db.rel.FK
    orphanId: Orphan.id
}

/// Form with FK field pointing to NumericOnly (no string field for label)
export interface NumericRefForm {
    @db.rel.FK
    codeId: NumericOnly.code
}

/// Form with FK field + @ui.type override
export interface OverriddenForm {
    @db.rel.FK
    @ui.type 'text'
    authorId: Author.id
}

/// Form with a ref but NO @db.rel.FK — probe must return undefined
export interface UnannotatedRefForm {
    authorId: Author.id
}

/// View field one hop away from the FK: `Issue.errorCode` carries `@db.rel.FK`
/// and points at the `ErrorCode` dictionary.
export interface IssueView {
    @meta.id
    id: number

    errorCode: Issue.errorCode
}

/// View field two hops away: `IssueReport.errorCode` → `Issue.errorCode` (FK)
/// → `ErrorCode.code`.
export interface IssueReportView {
    errorCode: IssueReport.errorCode
}

/// Chain that never reaches an FK — the probe must give up and return undefined.
export interface PlainNoteView {
    note: PlainNote.note
}

/// An FK with a `@db.default` of its own: the database fills it when a create form leaves it out
export interface DefaultedBookForm {
    title: string

    @db.rel.FK
    @db.default '1'
    authorId: Author.id

    @db.rel.FK
    categoryId: Category.id
}

/// A new form leaves its value-help fields unset unless they have a default (since 0.1.197)
export interface NewBookForm {
    title: string

    pages: number

    @db.rel.FK
    authorId: Author.id

    @db.rel.FK
    errorCode: ErrorCode.code

    @ui.valueHelp ErrorCode, 'code'
    reviewCode: string

    @db.rel.FK
    @meta.default '7'
    categoryId: Category.id

    shipping: {
        @db.rel.FK
        authorId: Author.id

        note: string
    }

    lines: NewBookLine[]
}

export interface NewBookLine {
    @db.rel.FK
    authorId: Author.id

    qty: number
}

/// Value-help fields the form renders without a picker keep the seed of their type (since 0.1.197)
export interface PickerlessRefForm {
    @db.rel.FK
    authorId: Author.id | null

    @ui.valueHelp ErrorCode, 'code'
    code: string | null

    @ui.form.type 'select'
    @ui.valueHelp ErrorCode, 'code'
    grade: 'E1' | 'E2'

    pair: [NewBookLine.authorId, string]
}

/// A required picker left unpicked fails as required (since 0.1.198)
export interface RequiredPickForm {
    title: string

    pages: number

    @db.rel.FK 'author'
    authorId: Author.id

    @db.rel.FK 'reviewer'
    @expect.message 'Pick a reviewer'
    reviewerId: Author.id

    @db.rel.FK
    errorCode: ErrorCode.code
}

/// Value-help fields the form does not render as a picker keep the validation they had (since 0.1.198)
export interface PickerScopeForm {
    unionChain: Issue.errorCode | null

    pair: [Issue.errorCode, string]

    codes: Issue.errorCode[]

    @db.rel.FK
    @ui.type 'text'
    authorId: Author.id

    @ui.valueHelp ErrorCode, 'code'
    reviewCode: string
}

/// A custom picker component (`@ui.form.component`) is still a picker (since 0.1.198)
export interface ComponentPickerForm {
    title: string

    @db.rel.FK 'author'
    @ui.form.component 'author-picker'
    authorId: Author.id

    /// The component wins over a custom type name
    @db.rel.FK 'editor'
    @ui.form.component 'author-picker'
    @ui.form.type 'author-search'
    editorId: Author.id

    /// A custom type name alone makes a plain field
    @db.rel.FK 'reviewer'
    @ui.form.type 'author-search'
    reviewerId: Author.id
}

/// An FK picker the form may leave empty: its own `@meta.default ''` means "none" (since 0.1.199)
export interface EmptyDefaultPickForm {
    @db.rel.FK 'source'
    @meta.default ''
    copyFrom: ErrorCode.code

    @db.rel.FK 'fallback'
    @meta.default 'E1'
    fallback: ErrorCode.code
}
