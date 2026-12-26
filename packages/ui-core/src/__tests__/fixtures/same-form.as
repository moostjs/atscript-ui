@meta.label 'Mail'
type Mail = {
    address: string
}

@meta.label 'Call'
type Call = {
    number: string
}

export interface LoginForm {
    @meta.label 'Name'
    name: string

    @meta.label 'Role'
    @ui.form.hint 'What one may do'
    @ui.literalLabel 'admin', 'Boss', 'May do everything.'
    @ui.literalLabel 'user', 'User'
    role: 'admin' | 'user'

    @meta.label 'Address'
    address: {
        @meta.label 'Street'
        street: string
    }

    contact: Mail | Call
}

type Node = {
    name: string
    parts: Node[]
}

export interface TreeForm {
    @meta.label 'Root'
    root: Node
}
