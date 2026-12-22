@db.http.path '/cities'
export interface TripCity {
    @meta.id
    code: string
    @ui.dict.label
    name: string
    country: string
}

export interface TripForm {
    @meta.label 'Country'
    country?: string

    @meta.label 'City'
    @ui.valueHelp TripCity, 'code', `country = TripForm.country`
    @ui.valueHelp.fill 'cityName', 'name'
    city?: string

    @meta.label 'City name'
    cityName?: string

    @meta.label 'Title'
    @meta.readonly
    @ui.form.fn.value '(v, data) => "To " + (data.cityName ?? "?")'
    title: string

    @meta.label 'Traveller'
    @ui.form.hint 'As in the passport'
    @expect.minLength 1, 'Who travels?'
    traveller: string
}
