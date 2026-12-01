/// Optional scalars of every default input, a required one, and two fields with a
/// mode of their own — business / technical optional fields (since 0.1.205).
export interface OptionalModeForm {
    @meta.label 'Note'
    note?: string

    @meta.label 'Memo'
    @ui.form.type 'textarea'
    memo?: string

    @meta.label 'Email'
    email?: string.email

    @meta.label 'Qty'
    qty?: number

    @meta.label 'Weight'
    @ui.form.suffix 'kg'
    weight?: number

    @meta.label 'Price'
    price?: decimal

    @meta.label 'Due'
    @ui.form.type 'date'
    due?: string

    @meta.label 'Status'
    status?: 'open' | 'closed'

    @meta.label 'Size'
    @ui.form.type 'radio'
    size?: 'S' | 'M'

    @meta.label 'Active'
    active?: boolean

    @meta.label 'Tech'
    @ui.form.optionalMode 'technical'
    tech?: string

    @meta.label 'Biz'
    @ui.form.optionalMode 'business'
    biz?: string

    @meta.label 'Title'
    title: string
}

/// Optional structures keep their Add / remove chrome in a business form.
export interface OptionalStructuresForm {
    @meta.label 'Reference'
    reference?: string | number

    @meta.label 'Roles'
    @ui.form.options 'Admin', 'admin'
    @ui.form.options 'Editor', 'editor'
    roles?: string[]
}
