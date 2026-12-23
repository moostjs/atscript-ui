export interface WholeValuesForm {
    @ui.form.options 'Admin', 'admin'
    @ui.form.options 'Editor', 'editor'
    @ui.form.options 'Viewer', 'viewer'
    roles: string[]

    @ui.form.type 'tags'
    tags: string[]

    @meta.label 'Address'
    @ui.form.component 'address'
    address: {
        street: string
        zip: string
    }

    @meta.label 'Contact'
    contact: string | {
        email: string
    }
}
