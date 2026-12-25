@ui.form.submit.hidden
export interface NoSubmitForm {
    name?: string
}

@ui.form.fn.submit.hidden '(data, context) => data.name === "hide" || !!context.hide'
export interface ComputedSubmitForm {
    name?: string
}

// The function decides, as for every other pair of annotations.
@ui.form.submit.hidden
@ui.form.fn.submit.hidden '() => false'
export interface BothSubmitForm {
    name?: string
}
