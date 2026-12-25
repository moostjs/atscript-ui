@ui.form.submit.hidden
export interface NoSubmitForm {
    name?: string
}

@ui.form.fn.submit.hidden '(data, context) => data.name === "hide" || !!context.hide'
export interface ComputedSubmitForm {
    name?: string
}
