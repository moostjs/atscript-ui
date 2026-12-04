/// Required fields a form hides: by their own `@ui.form.hidden`, while
/// `@ui.form.fn.hidden` says so, and inside a hidden section (since 0.1.211).
export interface HiddenErrorsForm {
    @meta.label 'Name'
    name: string

    @meta.label 'Tenant'
    @meta.required 'Tenant is missing'
    @ui.form.hidden
    tenant: string

    @meta.label 'Show code'
    showCode: boolean

    @meta.label 'Code'
    @meta.required 'Code is missing'
    @ui.form.fn.hidden '(v, data) => !data.showCode'
    code: string

    @meta.label 'Box'
    @ui.form.hidden
    box: {
        @meta.label 'City'
        @meta.required 'City is missing'
        city: string
    }
}
