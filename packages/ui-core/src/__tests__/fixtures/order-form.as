export interface OrderLine {
    @meta.label 'Product'
    @expect.minLength 1, 'Product is required'
    product: string
    @meta.label 'Quantity'
    qty: number
}

@meta.label 'Order'
export interface OrderForm {
    @meta.label 'Name'
    @expect.minLength 1, 'Name is required'
    name: string
    @meta.label 'E-mail'
    email?: string.email
    @meta.label 'Lines'
    lines: OrderLine[]
}

export interface BoxForm {
    size: [number, number]
}
