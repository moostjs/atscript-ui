// Dates of a service that takes one value for a date, and no range.
@db.table 'deliveries'
@db.http.path '/deliveries'
export interface Delivery {
    @meta.id
    id: number.int

    @meta.label 'Due'
    @ui.valueHelp.distinct
    due: string.day

    @ui.valueHelp.distinct
    sentAt: string.isoDate
}
