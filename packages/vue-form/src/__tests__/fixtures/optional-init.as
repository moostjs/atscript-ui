// Fixtures for the optional-leaf empty-state click → init flow.

export interface OptionalDecimalField {
    @meta.label 'Amount'
    amount?: decimal
}

export interface OptionalNumberField {
    @meta.label 'Count'
    count?: number
}

export interface OptionalStringField {
    @meta.label 'Note'
    note?: string
}

export interface OptionalDecimalWithAdornments {
    @meta.label 'Price'
    @ui.form.prefix '$'
    @ui.form.suffix 'USD'
    price?: decimal
}
