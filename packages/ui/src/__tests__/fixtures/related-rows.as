/// Rows of related tables edited in the form of an order (`form/related-rows.spec.ts`), also
/// written to a database there.

@db.table 'rr_orders'
@db.depth.limit 2
export interface RrOrder {
    @meta.id
    @db.default.increment
    id: number

    note?: string

    @db.rel.FK
    customerId?: RrCustomer.id

    @db.rel.to
    @ui.form.order 2
    customer?: RrCustomer

    @db.rel.from
    @ui.form.order 3
    lines?: RrLine[]

    @db.rel.from
    @ui.form.order 4
    remarks?: RrRemark[]

    @db.rel.via RrOrderTag
    @ui.form.order 5
    tags?: RrTag[]

    @db.column.version
    version: number
}

@db.table 'rr_customers'
export interface RrCustomer {
    @meta.id
    @db.default.increment
    id: number

    name: string

    phone?: string

    address?: {
        street: string
        city?: string
    }

    @db.column.version
    rev: number
}

@db.table 'rr_lines'
export interface RrLine {
    @meta.id
    @db.default.increment
    id: number

    @db.rel.FK
    orderId?: RrOrder.id

    product: string

    qty?: number

    /// Default strategy: a changed object is sent whole.
    pack?: {
        kind: string
        size?: string
    }

    @db.patch.strategy 'merge'
    ship?: {
        street: string
        city?: string
    }

    @db.writeOnly
    secret?: string

    @db.json
    meta?: {
        code: string
    }

    @db.column.derived
    code?: RrLine.meta.code

    @db.rel.from
    @ui.form.order 9
    parts?: RrPart[]

    @db.column.version
    rev: number
}

@db.table 'rr_parts'
export interface RrPart {
    @meta.id
    @db.default.increment
    id: number

    @db.rel.FK
    lineId?: RrLine.id

    name: string
}

/// A related table without a primary key.
@db.table 'rr_remarks'
export interface RrRemark {
    @db.rel.FK
    orderId?: RrOrder.id

    text: string
}

/// The key is a text the user types; `sku` is what the app compares rows by.
@db.table 'rr_tags'
export interface RrTag {
    @meta.id
    slug: string

    @expect.array.key
    sku: string

    name?: string
}

@db.table 'rr_order_tags'
export interface RrOrderTag {
    @meta.id
    @db.default.increment
    id: number

    @db.rel.FK
    orderId: RrOrder.id

    @db.rel.FK
    tagSlug: RrTag.slug
}

/// Related rows with a key of two fields.
@db.table 'rr_shelves'
@db.depth.limit 1
export interface RrShelf {
    @meta.id
    id: number

    @db.rel.from
    @ui.form.order 2
    slots: RrSlot[]
}

@db.table 'rr_slots'
export interface RrSlot {
    @meta.id
    @db.rel.FK
    shelfId: RrShelf.id

    @meta.id
    place: string

    holds?: string
}

/// Two rows of one table, told apart by the alias, and the row of a key of two fields.
@db.table 'rr_invoices'
export interface RrInvoice {
    @meta.id
    id: number

    @db.rel.FK 'payer'
    payerId: RrCustomer.id

    @db.rel.FK 'receiver'
    receiverId: RrCustomer.id | null

    @db.rel.FK
    orderId?: RrOrder.id

    @db.rel.FK 'slot'
    shelfId?: RrSlot.shelfId

    @db.rel.FK 'slot'
    slotPlace?: RrSlot.place

    @db.rel.to 'receiver'
    @ui.form.order 1
    receiver?: RrCustomer

    @db.rel.to 'payer'
    @ui.form.order 2
    payer?: RrCustomer

    @db.rel.to
    @ui.form.order 3
    order?: RrOrder

    @db.rel.to 'slot'
    @ui.form.order 4
    slot?: RrSlot
}
