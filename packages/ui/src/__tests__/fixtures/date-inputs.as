/// Numbers a new form shows as a date or time input, and plain ones (since 0.1.209).
export interface NewEventForm {
    @meta.label 'Starts'
    startsAt: number.timestamp

    @meta.label 'Day'
    @ui.form.type 'date'
    day: number

    @meta.label 'Opens'
    @ui.type 'time'
    opens: number

    @meta.label 'Reminder'
    @meta.default '1767225600000'
    remindAt: number.timestamp

    @meta.label 'Sequence'
    @ui.form.type 'number'
    sequence: number.timestamp

    @meta.label 'Seats'
    seats: number

    @meta.label 'Ends'
    endsAt?: number.timestamp

    @meta.label 'Slot'
    slot: {
        at: number.timestamp
        count: number
    }

    @meta.label 'Sessions'
    sessions: {
        at: number.timestamp
    }[]
}

/// Nullable numbers a new form shows as a date or time input, and others (since 0.1.209).
export interface NullableDateForm {
    @meta.label 'Starts'
    startsAt: number.timestamp | null

    @meta.label 'Day'
    @ui.form.type 'date'
    day: number | null

    @meta.label 'Ends'
    endsAt?: number.timestamp | null

    @meta.label 'Created'
    @db.default.now
    createdAt: number.timestamp | null

    @meta.label 'Seats'
    seats: number | null
}
