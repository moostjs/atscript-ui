/// A new record with a required timestamp and a required plain number (since 0.1.209).
export interface NewEventForm {
    @meta.label 'Starts'
    startsAt: number.timestamp

    @meta.label 'Seats'
    seats: number
}

/// Dates added to a list, and a required nullable date (since 0.1.209).
export interface DateAddForm {
    @meta.label 'Dates'
    dates: number.timestamp[]

    @meta.label 'Due'
    dueAt: number.timestamp | null
}
