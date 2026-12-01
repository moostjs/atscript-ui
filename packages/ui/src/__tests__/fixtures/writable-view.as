@db.table 'wv_users'
@db.http.path '/users'
export interface WvUser {
    @meta.id
    id: number

    @expect.minLength 3
    name: string
}

@db.table 'wv_tickets'
@db.http.path '/tickets'
export interface WvTicket {
    @meta.id
    id: number

    @meta.required
    title: string

    @db.rel.FK
    ownerId?: WvUser.id

    estimate: number

    spent: number

    /// Set by the server on insert; the form only shows it
    @meta.readonly
    @meta.required
    createdBy: string
}

/// The table's read model: join column, computed and host-computed fields
@db.view 'wv_ticket_rows'
@db.view.for WvTicket
@db.view.joins WvUser, `WvUser.id = WvTicket.ownerId`, 'left'
@db.view.writable
export interface WvTicketRow extends WvTicket {
    @meta.label 'Owner'
    ownerName?: WvUser.name

    @db.compute `estimate - spent`
    remaining: number

    @db.compute.host 'ownerId'
    ownerBadge?: string
}

/// The same join over a view that is not writable
@db.view 'wv_ticket_report'
@db.view.for WvTicket
@db.view.joins WvUser, `WvUser.id = WvTicket.ownerId`, 'left'
export interface WvTicketReport extends WvTicket {
    ownerName?: WvUser.name
}

/// An `as` copy of the writable view with a form's own labels: the fields its
/// block names are still the table's
export annotate WvTicketRow as WvTicketForm {
    @meta.label 'Ticket title'
    title

    @meta.label 'Estimate (h)'
    estimate
}
