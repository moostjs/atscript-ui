// Orders whose cells name records of other tables.

@db.table 'qv_customers'
@db.http.path '/api/customers'
export interface QvCustomer {
    @meta.id
    id: number

    @ui.dict.label
    name: string

    @ui.dict.descr
    trade?: string

    @ui.dict.attr
    city?: string

    currency: db.currencyCode

    @meta.label 'Open amount'
    @ui.dict.attr
    @db.amount.currency.ref 'currency'
    @db.column.precision 12, 2
    openAmount?: decimal

    phone?: string
}

// Nothing marked but its name.
@db.table 'qv_products'
@db.http.path '/api/products'
export interface QvProduct {
    @meta.id
    sku: string

    @ui.dict.label
    title: string

    stock: number
}

@db.table 'qv_orders'
export interface QvOrder {
    @meta.id
    id: number

    @meta.label 'Customer'
    @db.rel.FK 'customer'
    customerId?: QvCustomer.id

    @meta.label 'Product'
    @db.rel.FK
    productId?: QvProduct.sku

    // Its name is in the order.
    @meta.label 'Reseller'
    @db.rel.FK 'reseller'
    @ui.valueLabel 'resellerName'
    resellerId?: QvCustomer.id

    @ui.table.exclude
    resellerName?: string

    note?: string
}
