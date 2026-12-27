import { Customer } from './customer'

@meta.label 'Order'
@db.table 'orders'
@db.http.path '/api/orders'
export interface Order {
    @meta.id
    @meta.label 'No.'
    @ui.table.width '5em'
    id: number

    @meta.label 'Customer'
    @ui.table.width '16em'
    @db.rel.FK
    customerId: Customer.id

    @meta.label 'Status'
    @ui.table.width '8em'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'paid', 'Paid'
    @ui.literalLabel 'shipped', 'Shipped'
    status: 'open' | 'paid' | 'shipped'

    @meta.label 'Due'
    @ui.table.width '9em'
    due: string.day

    @meta.label 'Total'
    @ui.table.width '8em'
    @db.amount.currency 'EUR'
    @db.column.precision 10, 2
    @db.column.measure
    total: decimal
}
