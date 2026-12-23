export interface AmountForm {
    @meta.label 'Amount'
    @db.column.precision 12, 2
    amount: decimal
}
