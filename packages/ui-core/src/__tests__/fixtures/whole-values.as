export interface WholeValuesForm {
    @ui.form.options 'Admin', 'admin'
    @ui.form.options 'Editor', 'editor'
    @expect.minLength 1, 'Pick a role'
    roles: string[]

    @ui.form.type 'tags'
    tags: string.required[]

    @meta.label 'Address'
    address: {
        street: string
        zip: string
    }

    size: [number, number]

    contact: string | {
        email: string
    }

    rows: {
        labels: string[]
    }[]
}
