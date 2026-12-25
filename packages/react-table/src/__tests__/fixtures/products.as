@meta.label 'Product'
export interface Product {
    @meta.id
    id: string

    @meta.label 'Name'
    name: string

    @meta.label 'Price'
    @meta.description 'Without tax'
    price: number

    @meta.label 'Status'
    @ui.literalLabel 'on', 'On sale'
    @ui.literalLabel 'off', 'Sold out'
    status: 'on' | 'off'

    @meta.label 'Tags'
    tags: string[]
}

export interface Maker {
    @meta.id
    id: string

    @ui.dict.label
    name: string
}

export interface CityForm {
    @meta.label 'Product'
    @ui.form.type 'ref'
    product: string
}
