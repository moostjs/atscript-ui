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

/// A record with text dates: a calendar day and an ISO instant (since 0.1.211).
export interface TextDateForm {
    @meta.label 'Due'
    dueOn: string.date

    @meta.label 'Reviewed'
    reviewedAt: string.isoDate
}

/// A required pair of dates in a new record (since 0.1.211).
export interface NewRangeForm {
    @meta.label 'Period'
    period: [number.timestamp, number.timestamp]
}

/// Text dates under another input, a nullable one, and a plain string (since 0.1.211).
export interface TextDateKinds {
    @ui.form.type 'date'
    dayOfIso: string.isoDate

    @ui.form.type 'datetime'
    momentOfDay: string.date

    nullableIso: string.isoDate | null

    nullableDay: string.date | null

    @ui.form.type 'datetime'
    plain: string
}
