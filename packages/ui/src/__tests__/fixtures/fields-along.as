/// Data paths through every kind of field: an object rendered inline, an
/// array's item, a tuple's position, a union's variant (since 0.1.211).
export interface AlongForm {
    title: string

    shipping: {
        city: string
    }

    @meta.label 'Lines'
    lines: {
        sku: string
    }[]

    range: [number, number]

    pay: { kind: 'card', number: string } | { kind: 'cash', note: string }
}
