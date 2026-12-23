export interface SaveLine {
    @expect.array.key
    sku: string
    qty: number
}

export interface SaveCard {
    kind: 'card'
    digits: string
}

export interface SaveIban {
    kind: 'iban'
    iban: string
}

/// One of each kind of value a save can overlap with.
export interface SaveForm {
    @normalize.trim
    name: string
    @meta.label 'Address'
    address: {
        city: string
        zip: string
    }
    @meta.label 'Billing'
    billing?: {
        city: string
    }
    lines: SaveLine[]
    notes: { text: string }[]
    tags: string[]
    payment: SaveCard | SaveIban
}

/// `updatedAt` and `saves` are the server's own, as is the version.
export interface SaveVersionedForm {
    @normalize.trim
    name: string
    note?: string
    updatedAt?: number.timestamp.updated
    @db.onUpdate.inc
    saves: number.int
    @db.column.version
    version: number.int
}

/// Its own field is called as the container's.
export interface SaveValueForm {
    value: string
}
