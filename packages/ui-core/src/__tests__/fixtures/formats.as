/// Columns with a format that databases have a type of their own for
export interface Device {
    @meta.id
    id: string.uuid

    address?: string.ip

    owner: string.uuid | null

    name: string
}
