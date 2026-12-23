@meta.label 'Contact'
export interface Contact {
    @meta.label 'Name'
    @meta.required 'Name is needed'
    name: string

    @meta.label 'Phones'
    @ui.array.add.label 'New phone'
    @ui.array.remove.label 'Remove phone'
    phones: string[]

    @meta.label 'Rating'
    @ui.form.component 'stars'
    rating: number
}
