/// Payments: amounts stored in the smallest unit of their currency. `1999` is 19.99 euros
/// or 1,999 yen; the table and the form show and take the main unit.
@db.table 'payments'
export interface PaymentsTable {
    @meta.id
    @db.default.increment
    id: number

    @meta.label 'Reference'
    @meta.required 'Enter a reference'
    @ui.form.grid.colSpan 'half'
    reference: string

    @meta.label 'Currency'
    @db.column.dimension
    @ui.valueHelp.distinct
    @ui.form.grid.colSpan 'half'
    currency: db.currencyCode

    @meta.label 'Amount'
    @db.column.measure
    @db.amount.minor.ref 'currency'
    @expect.min 1
    @ui.form.grid.colSpan 'half'
    amount: number.int

    @meta.label 'Fee'
    @meta.description 'Always in euros'
    @db.amount.minor 'EUR'
    @ui.form.grid.colSpan 'half'
    fee?: long

    @db.column.version
    version: number.int
}
