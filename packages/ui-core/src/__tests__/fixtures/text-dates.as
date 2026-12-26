/// Text dates under another input, a nullable one, and a plain string (since 0.1.211).
export interface TextDateKinds {
    @ui.form.type 'date'
    dayOfIso: string.isoDate

    @ui.form.type 'datetime'
    momentOfDay: string.date

    @ui.form.type 'datetime'
    momentOfRealDay: string.day

    nullableRealDay: string.day | null

    nullableIso: string.isoDate | null

    nullableDay: string.date | null

    @ui.form.type 'datetime'
    plain: string
}
