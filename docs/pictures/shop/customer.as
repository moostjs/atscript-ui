@meta.label 'Customer'
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
    @meta.id
    @meta.label 'No.'
    @ui.table.width '5.2em'
    id: number

    @meta.label 'Name'
    @ui.table.width '9.2em'
    @ui.dict.label 'text'
    @db.index.fulltext 'customers_search'
    name: string

    @meta.label 'City'
    @ui.table.width '5.5em'
    @ui.dict.descr
    city: string

    @meta.label 'Contact'
    contact: string

    @meta.label 'Customer since'
    since: string.day

    @meta.label 'Open amount'
    @db.amount.currency 'EUR'
    @db.column.precision 10, 2
    openAmount: decimal
}

// The same customers as on the pages of the docs, where a name has its number behind it.
@meta.label 'Customer'
@db.table 'docs_customers'
@db.http.path '/api/docs/customers'
export interface DocsCustomer {
    @meta.id
    @meta.label 'No.'
    id: number

    @meta.label 'Name'
    @ui.dict.label
    @db.index.fulltext 'docs_customers_search'
    name: string

    @meta.label 'City'
    @ui.dict.descr
    city: string
}
