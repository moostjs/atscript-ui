/// Union fields of every marker case — the variant's emptied value judged by the union (C1).
export interface UnionMarkers {
    @meta.required
    note: string | null

    either: string | number

    maybe?: string | number

    @meta.readonly
    locked: string | number
}

@ui.form.type 'tags'
type Codes = number[]

/// A free-entry array as a union variant (C2): numbers; unique as the union's constraint.
export interface TagsVariant {
    @expect.array.uniqueItems
    x: Codes | null
}

/// A `@ui.form.validate` rule that records its `entry` in `context.seen` (C4).
export interface EntryRow {
    @ui.form.validate '(v, data, context, entry) => (context.seen.push(entry), true)'
    qty: number
}

export interface EntryProbe {
    rows: EntryRow[]
}
