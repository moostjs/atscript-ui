/// A table with create-only and update-only fields (`@atscript/db` 0.1.213) — a
/// form per write mode (since 0.1.209). `approvalLevel` is a required
/// update-only number without a default; `approvedBy` has a default.
@db.table 'wl_orders'
export interface WlOrder {
    @meta.id
    id: number

    title: string

    @db.writable.create
    orderType: string

    @db.writable.update
    @meta.default 'nobody'
    approvedBy?: string

    @db.writable.update
    approvalLevel: number
}

/// Flagged object fields rendered inline (no `@ui.form.*`): a create-only
/// `shipTo` and a required update-only `approval` — the server's as a whole in
/// the form whose write may not set them (since 0.1.209).
@db.table 'wl_shipments'
export interface WlShipment {
    @meta.id
    id: number

    title: string

    @db.writable.create
    shipTo: {
        street: string
        city: string
    }

    @db.writable.update
    approval: {
        by: string
        level: number
    }
}

