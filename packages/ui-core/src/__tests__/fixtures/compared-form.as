export interface ComparedForm {
    @ui.form.validate '(v, data) => !v || !!data.greeting || "Write a greeting"'
    gift: boolean

    greeting?: string

    note?: string
}
