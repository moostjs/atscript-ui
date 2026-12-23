@meta.label 'Product'
export interface Product {
    @meta.id
    id: string

    @meta.label 'Name'
    name: string

    @meta.label 'Price'
    price: number

    @meta.label 'Status'
    @ui.literalLabel 'on', 'On sale'
    @ui.literalLabel 'off', 'Sold out'
    status: 'on' | 'off'

    @meta.label 'Tags'
    tags: string[]
}

export interface CityForm {
    @meta.label 'Product'
    @ui.form.type 'ref'
    product: string
}
