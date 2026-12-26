/// Dictionaries whose key has a format

@db.http.path '/things'
export interface UuidKeyed {
    @meta.id
    id: string.uuid

    name: string
}

export interface NullableUuidKeyed {
    id: string.uuid | null

    name: string
}

export interface DateKeyed {
    @meta.id
    id: string.date

    name: string
}

export interface DayKeyed {
    @meta.id
    id: string.day

    name: string
}

export interface IsoDateKeyed {
    @meta.id
    id: string.isoDate

    name: string
}

export interface Ipv4Keyed {
    @meta.id
    id: string.ipv4

    name: string
}

export interface IpKeyed {
    @meta.id
    id: string.ip

    name: string
}

/// A text with a pattern of the app: a plain text for the database
export interface PatternKeyed {
    @meta.id
    @expect.pattern "^[A-Z]{2}-\\d{4}$"
    id: string

    name: string
}

/// A format no database has a type for
export interface EmailKeyed {
    @meta.id
    id: string.email

    name: string
}

/// A table with pickers of the values it holds
@db.http.path '/devices'
export interface Device {
    @ui.valueHelp.distinct
    owner: string.uuid

    @ui.valueHelp.distinct
    seen?: string.date

    @ui.valueHelp.distinct
    built?: string.day

    @ui.valueHelp.distinct
    city: string

    @ui.valueHelp.distinct
    seats: number.int
}
