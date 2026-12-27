@meta.label 'Customer'
@db.table 'customers'
@db.http.path '/api/customers'
export interface Customer {
    @meta.id
    @meta.label 'No.'
    id: number

    @meta.label 'Name'
    @ui.dict.label 'text'
    @db.index.fulltext 'customers_search'
    name: string

    @meta.label 'City'
    @ui.dict.descr
    city: string
}
