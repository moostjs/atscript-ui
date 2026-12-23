/// A form whose type is read again: in another language, or with something in it changed.
@meta.label 'Mail'
type Mail = {
    @meta.label 'Address'
    @meta.required 'Mail is needed'
    address: string
}

@meta.label 'Call'
type Call = {
    @meta.label 'Number'
    number: string
}

type Line = {
    @meta.label 'Note'
    @meta.required 'Note is needed'
    note: string
}

@meta.label 'Order'
@ui.form.submit.text 'Send'
export interface OrderAgain {
    @meta.label 'Title'
    @meta.required 'Title is needed'
    @ui.form.placeholder 'A title'
    @ui.form.hint 'Short'
    title: string

    @meta.label 'Status'
    @ui.literalLabel 'open', 'Open'
    @ui.literalLabel 'done', 'Done'
    status?: 'open' | 'done'

    @meta.label 'Owner'
    @meta.required 'Owner is needed'
    @ui.form.type 'ref'
    owner: string

    @meta.label 'Roles'
    @ui.form.options 'Boss', 'boss'
    @ui.form.options 'Clerk', 'clerk'
    roles: string[]

    @meta.label 'Weight'
    @db.unit 'kg'
    weight?: number

    @meta.label 'Place'
    place: {
        @meta.label 'Street'
        @meta.required 'Street is needed'
        street: string
    }

    @meta.label 'Lines'
    @ui.form.label.singular 'Line'
    lines: Line[]

    @meta.label 'Extras'
    extras: (Mail | Call)[]

    @meta.label 'Spot'
    spot: [Lat, Lng]

    @meta.label 'Contact'
    contact: Mail | Call
}

@meta.label 'Latitude'
type Lat = number

@meta.label 'Longitude'
type Lng = number

/// Another form, with a field of the same name.
export interface OtherOrder {
    @meta.label 'Title'
    @meta.required 'Title is needed'
    @ui.form.placeholder 'A title'
    @ui.form.hint 'Short'
    title: string

    @meta.label 'Owner'
    @meta.required 'Owner is needed'
    @ui.form.type 'ref'
    owner: string
}
