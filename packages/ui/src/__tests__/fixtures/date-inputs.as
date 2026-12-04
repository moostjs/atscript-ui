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

/// Strings a new form shows as a date or time input, and plain ones (since 0.1.211).
export interface NewTextDateForm {
    @meta.label 'Due'
    dueOn: string.date

    @meta.label 'Reviewed'
    reviewedAt: string.isoDate

    @meta.label 'Opens'
    @ui.form.type 'time'
    opens: string

    @meta.label 'Shipped'
    shippedOn: string.date | null

    @meta.label 'Code'
    @ui.form.type 'text'
    code: string.date

    @meta.label 'Note'
    note: string
}

/// Tuples of date inputs in a new record: a required range of timestamps, one
/// of a nullable day and a count, and an optional range (since 0.1.211).
export interface NewRangeForm {
    @meta.label 'Period'
    period: [number.timestamp, number.timestamp]

    @meta.label 'Window'
    window: [string.date | null, number]

    @meta.label 'Pause'
    pause?: [number.timestamp, number.timestamp]
}
