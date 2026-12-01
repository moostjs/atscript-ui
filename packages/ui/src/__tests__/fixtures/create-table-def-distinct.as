@db.table 'customers'
@db.http.path '/customers'
export interface DistinctCustomer {
    @meta.id
    id: number

    @ui.valueHelp.distinct
    city?: string

    @ui.valueHelp.distinct
    country?: string

    /// no opt-in annotation
    region?: string

    @ui.valueHelp.distinct
    tier: 'gold' | 'silver'
}

/// A view over the table with host-computed fields (`@db.compute.host`)
@db.view 'customer_rows'
@db.view.for DistinctCustomer
export interface CustomerRow extends DistinctCustomer {
    @meta.label 'Unread'
    @ui.table.width '6em'
    @db.compute.host 'id'
    unreadCount?: number.int

    @db.compute.host 'region'
    ownerName?: string

    @ui.table.exclude
    @db.compute.host
    hidden?: string
}
