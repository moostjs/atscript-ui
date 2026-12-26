/// Objects, a union, a list and a third level, for the types of `FieldPathOf` / `FieldValueAt`.
export interface PathsOrder {
    status: 'new' | 'paid'
    stock: number
    address: {
        city: string
        geo?: {
            lat: number
        }
    }
    billing?: {
        zip?: string
    }
    payment?: {
        kind: 'card'
        last4: string
    } | {
        kind: 'invoice'
        dueDays: number
    }
    lines: {
        sku: string
    }[]
}
