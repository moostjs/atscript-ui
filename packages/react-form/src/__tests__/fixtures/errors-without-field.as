@meta.label 'Email contact'
type EmailContact = {
    @meta.label 'Email'
    email: string
}

@meta.label 'Phone contact'
type PhoneContact = {
    @meta.label 'Phone'
    phone: string
}

/// Every place an error's path can lead to: a field, a hidden one, one in a closed section, one of
/// another variant, a row.
@ui.form.validate '(v) => v.title !== "forbidden" || "This title is not allowed"'
export interface FormLevelForm {
    @meta.label 'Title'
    title: string

    @meta.label 'Secret'
    @ui.form.hidden
    secret: string

    @meta.label 'Box'
    box: {
        @meta.label 'City'
        @meta.required 'City is missing'
        city: string
    }

    @meta.label 'Contact'
    contact: EmailContact | PhoneContact

    @meta.label 'Rows'
    rows: {
        @meta.label 'Name'
        name: string
    }[]
}

@meta.label 'Contact alone'
export type AnyContact = EmailContact | PhoneContact
