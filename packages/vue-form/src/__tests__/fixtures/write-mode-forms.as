/// A record with an update-only section whose fields are required: a create
/// form shows the section read-only and a new record leaves it unset (since
/// 0.1.211).
export interface WmShipment {
    @meta.label 'Title'
    @meta.required
    title: string

    @meta.label 'Approval'
    @db.writable.update
    approval: {
        @meta.label 'By'
        by: string

        @meta.label 'Level'
        level: number
    }

    @meta.label 'Stops'
    @db.writable.update
    stops: {
        @meta.label 'Stop'
        at: string
    }[]
}
