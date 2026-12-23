export interface MaxLengthArrayForm {
    @expect.maxLength 2
    items: string[]
}

export interface MinLengthArrayForm {
    @expect.minLength 2
    items: string[]
}

export interface ArrayButtonsForm {
    @meta.label 'Words'
    @ui.form.label.singular 'word'
    @ui.array.add.label 'New word'
    @ui.array.remove.label 'Remove word'
    words: string[]

    @meta.label 'People'
    @ui.array.remove.label 'Remove person'
    people: {
        @meta.label 'Name'
        name: string
    }[]

    @meta.label 'Codes'
    @ui.array.add.label 'New code'
    @ui.array.remove.label 'Remove code'
    codes: (string | number)[]

    @meta.label 'Notes'
    @ui.form.label.singular 'note'
    notes: string[]
}

/// Rows that are arrays or tuples themselves.
export interface RowsOfRowsForm {
    @meta.label 'Points'
    @ui.array.remove.label 'Remove point'
    @expect.minLength 1
    points: [number, number][]

    @meta.label 'Mixed'
    mixed: (string | string[])[]

    @meta.label 'Fixed'
    @meta.readonly
    fixed: [number, number][]
}

/// A form that is an array itself
@meta.label 'Names'
export type NamesForm = string[]

export interface SingularLabelArray {
    @ui.form.label.singular 'tag'
    items: string[]
}

export interface RequiredArrayForm {
    @expect.minLength 1, 'At least one item required'
    items: string[]
}

export interface OptionalLabelArrayForm {
    @meta.label 'Tags'
    @ui.form.label.singular 'tag'
    items?: string[]
}

export interface PhoneItem {
    @expect.minLength 1, 'Label is required'
    label: string
    @expect.minLength 1, 'Number is required'
    number: string
}

export interface PhonesArrayForm {
    @expect.minLength 1, 'At least one phone required'
    items: PhoneItem[]
}

/// The add button opens a menu of the variants
export interface UnionRowsForm {
    items: (string | number)[]
}

// ── Tuple fixtures ──

export interface RequiredTupleForm {
    coords: [number, number]
}

@meta.label 'Latitude'
type Latitude = number

@meta.label 'Longitude'
type Longitude = number

export interface LabeledTupleForm {
    coords: [Latitude, Longitude]
}

export interface OptionalTupleForm {
    @meta.label 'Coordinates'
    coords?: [number, number]
}

// ── Nested arrays ──

export interface NestedRowsForm {
    lines: {
        title: string
        subs: {
            @meta.required 'Name is required'
            name: string
            tags: string[]
        }[]
    }[]
}
