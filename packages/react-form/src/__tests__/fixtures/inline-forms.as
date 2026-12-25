export interface HiddenFirstForm {
    @meta.label 'Lines'
    lines: {
        @ui.form.hidden
        id?: string
        @meta.label 'Product'
        product: string
    }[]

    @meta.label 'Payment'
    payment?: CardPayment | BankPayment
}

@meta.label 'Card'
export interface CardPayment {
    @ui.form.hidden
    kind: 'card'
    @meta.label 'Number'
    number: string
}

@meta.label 'Bank'
export interface BankPayment {
    @ui.form.hidden
    kind: 'bank'
    @meta.label 'IBAN'
    iban: string
}

export interface InlineForm {
    @meta.readonly
    fixed: {
        @meta.label 'City'
        city: string
        @meta.label 'Tags'
        tags: string[]
    }

    box?: {
        @meta.label 'Zip'
        @meta.required 'Need it'
        zip: string
    }

    @meta.label 'Address'
    @ui.form.fn.label '(v) => "Address in " + (v?.town ?? "?")'
    address: {
        @meta.label 'Town'
        town: string
    }
}

export interface ComparedForm {
    @meta.label 'Gift'
    @ui.form.validate '(v, data) => !v || !!data.greeting || "Write a greeting"'
    gift: boolean

    @meta.label 'Greeting'
    greeting?: string
}

export interface LookForm {
    @meta.label 'Total'
    @ui.form.classes 'fixed'
    @ui.form.fn.classes '(v) => ({ late: v > 3 })'
    @ui.form.styles 'opacity: 1'
    @ui.form.fn.styles '(v) => ({ color: v > 3 ? "red" : "blue" })'
    total: number
}
