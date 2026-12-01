@meta.label 'Email contact'
type MailContact = {
    @meta.label 'Email'
    email: string
}

@meta.label 'Phone contact'
type CallContact = {
    @meta.label 'Phone'
    phone: string
}

/// Unset optional fields: a disabled / read-only one cannot be switched on.
export interface LockedUnsetOptionals {
    @meta.label 'Note'
    @ui.form.disabled
    note?: string

    @meta.label 'Code'
    @meta.readonly
    code?: string

    @meta.label 'Memo'
    @meta.readonly
    @ui.form.type 'textarea'
    memo?: string

    @meta.label 'Status'
    @meta.readonly
    status?: 'draft' | 'done'

    @meta.label 'Address'
    @meta.readonly
    address?: {
        @meta.label 'Street'
        street: string
    }

    @meta.label 'Tags'
    @ui.form.disabled
    tags?: string[]

    @meta.label 'Point'
    @meta.readonly
    point?: [number, number]

    @meta.label 'Contact'
    @meta.readonly
    contact?: MailContact | CallContact

    @meta.label 'Open'
    open?: string

    @meta.label 'Extra'
    extra?: {
        @meta.label 'Info'
        info: string
    }
}

/// Read-only arrays: no add / remove / clear, and every item renders read-only.
export interface ReadonlyArrays {
    @meta.label 'Tags'
    @meta.readonly
    tags: string[]

    @meta.label 'Lines'
    @meta.readonly
    lines: {
        @meta.label 'Name'
        name: string

        @meta.label 'Codes'
        codes: string[]

        @meta.label 'Kind'
        kind: 'a' | 'b'
    }[]

    @meta.label 'Notes'
    @meta.readonly
    notes?: string[]

    @meta.label 'Contacts'
    @meta.readonly
    contacts: (MailContact | CallContact)[]

    @meta.label 'Point'
    @meta.readonly
    point: [number, number]

    @meta.label 'Open'
    open: string[]
}

/// A disabled array: its items are disabled too.
export interface DisabledArray {
    @meta.label 'Tags'
    @ui.form.disabled
    tags: string[]
}

/// An array read-only by a fn: its items follow it.
export interface DynamicReadonlyArray {
    @meta.label 'Locked'
    locked: boolean

    @meta.label 'Tags'
    @ui.form.fn.readonly '(v, data) => data.locked'
    tags: string[]
}

/// Read-only dropdown / radios next to editable ones.
export interface ReadonlyChoices {
    @meta.label 'Status'
    @meta.readonly
    @ui.literalLabel 'draft', 'Draft'
    @ui.literalLabel 'done', 'Done'
    status: 'draft' | 'done'

    @meta.label 'Level'
    @meta.readonly
    @ui.form.type 'radio'
    level: 'low' | 'high'

    @meta.label 'Phase'
    @meta.readonly
    @ui.form.placeholder 'Pick a phase'
    phase: 'draft' | 'done'

    @meta.label 'Stage'
    stage: 'draft' | 'done'

    @meta.label 'Size'
    @ui.form.type 'radio'
    size: 'low' | 'high'
}
