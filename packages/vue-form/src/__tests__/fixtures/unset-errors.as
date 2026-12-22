/// Optional fields that are not set: the error shows with the "Not set" / "Add …"
/// placeholder. An absent note passes, a stored `null` fails on submit.
export interface UnsetErrorsForm {
    @meta.label 'Note'
    @meta.description 'About the note'
    @ui.form.hint 'Keep it short'
    @meta.required 'note is needed'
    note?: string

    @meta.label 'Memo'
    @ui.form.type 'textarea'
    memo?: string

    @meta.label 'Status'
    status?: 'open' | 'closed'

    @meta.label 'Roles'
    @ui.form.options 'Admin', 'admin'
    @ui.form.options 'Editor', 'editor'
    roles?: string[]

    @meta.label 'Owner'
    @ui.form.type 'ref'
    owner?: string

    @meta.label 'Phones'
    @meta.description 'Where to call'
    phones?: string[]

    @meta.label 'Address'
    address?: {
        @meta.label 'City'
        city: string
    }

    @meta.label 'Origin'
    origin?: [number, number]

    @meta.label 'Contact'
    contact?: string | number
}

/// The same placeholders on fields the user cannot edit.
export interface LockedUnsetForm {
    @meta.label 'Note'
    @ui.form.disabled
    note?: string

    @meta.label 'Memo'
    @ui.form.type 'textarea'
    @meta.readonly
    memo?: string

    @meta.label 'Phones'
    @ui.form.disabled
    phones?: string[]

    @meta.label 'Address'
    @meta.readonly
    address?: {
        @meta.label 'City'
        city: string
    }

    @meta.label 'Contact'
    @ui.form.disabled
    contact?: string | number
}

/// A section the app renders itself, with its own `empty` slot.
export interface UnsetSectionForm {
    @meta.label 'Sessions'
    @ui.form.component 'sessions'
    sessions?: string[]
}
