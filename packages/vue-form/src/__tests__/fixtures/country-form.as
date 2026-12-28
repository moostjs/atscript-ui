// Numbers of every kind, written as the country of the user does.

export interface CountryForm {
    @meta.label 'Cents'
    @db.amount.minor 'EUR'
    cents?: number.int

    @meta.label 'Price'
    @db.amount.currency 'EUR'
    @db.column.precision 12, 2
    price?: decimal

    @meta.label 'Weight'
    @db.unit 'kg'
    @db.column.precision 12, 3
    weight?: decimal

    @meta.label 'Length'
    @db.unit 'm'
    length?: number
}
