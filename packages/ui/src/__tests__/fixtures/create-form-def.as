// ── Object types — basic shape + rootField/flatMap probes ────

/// Simple object with string/number/boolean — also used as the source
/// for a "plain string" prop in non-object-root tests.
export interface SimpleObject {
    name: string
    age: number
    active: boolean
}

/// Object with three ordered fields — sort order: 1, 2, 3.
export interface ObjectWithOrder {
    @ui.form.order 2
    email: string

    @ui.form.order 1
    name: string

    @ui.form.order 3
    bio: string
}

/// One ordered + one unordered field — unordered must come last.
export interface PartialOrderObject {
    unordered: string

    @ui.form.order 1
    first: string
}

/// @ui.type overrides default type inference for primitives.
export interface TextareaObject {
    @ui.type 'textarea'
    bio: string
}

/// Hidden field must still appear in fields[].
export interface HiddenObject {
    @ui.form.hidden
    secret: string

    visible: string
}

/// Phantom prop — ui.paragraph is the closest @-level phantom; the test
/// only asserts `phantom === true`, not the type.
export interface PhantomObject {
    note: ui.paragraph
}

/// Object with a single static field — used to assert allStatic is true.
export interface StaticObject {
    name: string
}

/// Object with a numeric `version` column — opts.versionColumn must
/// skip it from fields[] while keeping it in flatMap.
export interface VersionedObject {
    name: string
    age: number
    version: number
}

// ── Nested objects ────────────────────────────────────────────

/// Flat inner with no @meta.label / @ui.form.component — inlined.
export interface FlatNestedObject {
    address: {
        street: string
        city: string
    }
}

/// Inner with @meta.label — kept as a structured object field.
@meta.label 'Address'
type LabeledAddress = {
    street: string
}

export interface LabeledNestedObject {
    address: LabeledAddress
}

/// Inner with @ui.form.component — kept as a structured object field.
@ui.form.component 'custom-address'
type ComponentAddress = {
    street: string
}

export interface ComponentNestedObject {
    address: ComponentAddress
}

/// Inner with @meta.label + @ui.form.type — `customType` surfaces.
@meta.label 'Address'
@ui.form.type 'address-card'
type LabeledTypedAddress = {
    street: string
}

export interface LabeledTypedNestedObject {
    address: LabeledTypedAddress
}

/// Inner with @meta.description only — kept, so the description renders.
export interface DescribedNestedObject {
    @meta.description 'Postal address'
    address: {
        street: string
    }
}

/// Inner with @ui.form.type only — kept, so the named component mounts.
export interface TypedNestedObject {
    @ui.form.type 'address-card'
    address: {
        street: string
    }
}

/// Inner with @ui.type only — same dispatch as @ui.form.type.
export interface UiTypedNestedObject {
    @ui.type 'address-card'
    address: {
        street: string
    }
}

/// Inner with @ui.form.pushDown only — kept, so it can be partitioned
/// into the below-submit grid.
export interface PushedDownNestedObject {
    @ui.form.pushDown
    consent: {
        accepted: boolean
    }

    name: string
}

/// Inner hidden via @ui.form.hidden — kept, so the whole struct hides.
export interface HiddenNestedObject {
    @ui.form.hidden
    secret: {
        token: string
    }

    visible: string
}

/// Inner with @ui.form.order only — order positions siblings, so it does
/// NOT make a namespace object a field of its own.
export interface OrderedNestedObject {
    @ui.form.order 1
    address: {
        street: string
    }

    @ui.form.order 2
    name: string
}

/// Same shape as FlatNestedObject, reached through a named interface —
/// pins that inline literals and referenced interfaces behave identically.
interface ReferencedAddress {
    street: string
    city: string
}

export interface ReferencedFlatNestedObject {
    address: ReferencedAddress
}

/// Referenced interface with a prop-site @meta.label.
export interface ReferencedLabeledNestedObject {
    @meta.label 'Address'
    address: ReferencedAddress
}

// ── Array fields ─────────────────────────────────────────────

/// Object containing a plain string array.
export interface ArrayOfString {
    tags: string[]
}

/// Array with @ui.form.type override — customType: 'tag-input'.
export interface ArrayWithFormType {
    @ui.form.type 'tag-input'
    tags: string[]
}

/// Free-entry arrays: `@ui.form.type 'tags'`, or a multiselect with nothing
/// to pick from (`plainMulti`); `pickMulti` has options and stays a picker.
export interface TagsArrays {
    @ui.form.type 'tags'
    tags: string[]

    @ui.form.type 'multiselect'
    plainMulti: string[]

    @ui.form.type 'multiselect'
    pickMulti: ('a' | 'b')[]
}

/// Object used as the source for a root-level array prop —
/// `RootArrayContainer.type.props.get('items')` is the array itself.
export interface RootArrayContainer {
    items: string[]
}

// ── Union fields ─────────────────────────────────────────────

/// Heterogeneous string|number union — multi-variant.
/// Also used by buildUnionVariants tests.
export interface MultiVariantUnion {
    value: string | number
}

/// Pure literal union → renders as <select>.
export interface PureLiteralUnion {
    choice: 'a' | 'b'
}

/// Pure literal union + @ui.type 'radio' override.
export interface LiteralUnionRadio {
    @ui.type 'radio'
    choice: 'a' | 'b'
}

/// Mixed union (literal + number) — stays as union.
export interface MixedUnion {
    value: 'a' | number
}

/// Multi-variant union + @ui.form.type — customType: 'contact-card'.
export interface UnionWithFormType {
    @ui.form.type 'contact-card'
    contact: string | number
}

// ── Tuples ───────────────────────────────────────────────────

/// 2-tuple [string, number].
export interface TupleTwo {
    pair: [string, number]
}

/// 3-tuple [number, number, number] with @ui.form.type override.
export interface TupleRgbPicker {
    @ui.form.type 'rgb-picker'
    logoRgb: [number, number, number]
}

// ── Primitive tags ───────────────────────────────────────────

/// ui.select primitive → select type.
export interface SelectTagObject {
    choice: ui.select
}

/// ui.radio primitive → radio type.
export interface RadioTagObject {
    choice: ui.radio
}

/// ui.action primitive → action type + phantom.
export interface ActionTagObject {
    submit: ui.action
}

/// ui.select + @ui.type override.
export interface SelectTagWithUiType {
    @ui.type 'custom-select'
    choice: ui.select
}

// ── Measurement & date dispatch ──────────────────────────────

/// number.timestamp → datetime type.
export interface TimestampObject {
    at: number.timestamp
}

/// Text dates: string.day and string.date → date, string.isoDate → datetime; a declared type wins (since 0.1.211).
export interface TextDateObject {
    day: string.date
    at: string.isoDate
    @ui.form.type 'text'
    typed: string.date
    plain: string
    exact: string.day
    exactOrNone: string.day | null
}

/// decimal design type → decimal type.
export interface DecimalObject {
    score: decimal
}

/// decimal + @db.amount.currency → decimal type.
export interface DecimalCurrencyObject {
    @db.amount.currency 'EUR'
    total: decimal
}

/// number + @db.unit → number type (single-input with suffix).
export interface NumberUnitObject {
    @db.unit 'kg'
    weight: number
}

/// decimal + @db.unit → decimal type.
export interface DecimalUnitObject {
    @db.unit '°C'
    temperature: decimal
}

/// number + @db.unit.ref → number type.
export interface NumberUnitRefObject {
    unitCode: string

    @db.unit.ref 'unitCode'
    weight: number
}

/// number + @ui.form.prefix → number type.
export interface NumberPrefixObject {
    @ui.form.prefix '+1'
    rate: number
}

/// decimal + @ui.form.suffix → decimal type.
export interface DecimalSuffixObject {
    @ui.form.suffix '/100'
    score: decimal
}

/// number + @ui.form.suffix.ref → number type.
export interface NumberSuffixRefObject {
    unit: string

    @ui.form.suffix.ref 'unit'
    quantity: number
}

/// decimal + @ui.form.prefix.ref → decimal type.
export interface DecimalPrefixRefObject {
    currency: string

    @ui.form.prefix.ref 'currency'
    amt: decimal
}

/// Plain number — falls through to designType branch.
export interface PlainNumberObject {
    count: number
}

/// string + @ui.form.type 'date' → date input.
export interface StringDateObject {
    @ui.form.type 'date'
    d: string
}

// ── buildUnionVariants helpers ───────────────────────────────

/// Union with an object variant carrying @meta.label 'Person'.
/// Used to assert variant label resolution for object items.
@meta.label 'Person'
type Person = {
    name: string
}

export interface PersonStringUnion {
    val: Person | string
}

// ── Declared form actions ────────────────────────────────────

/// One data field + one `@ui.form.action` field — getDeclaredFormActions must
/// yield the action id (withData:false) and skip the plain data field.
export interface FormWithAction {
    @meta.label 'Username'
    username: string

    @meta.label 'Resend Code'
    @ui.form.action 'resend', 'Resend'
    resendAction: ui.action
}

/// Actions inside a section, and one in the rows of an array.
export interface SectionActionsForm {
    @meta.label 'Contact'
    contact: {
        phone: string

        @ui.form.action 'resend', 'Resend'
        resendAction: ui.action

        @meta.label 'More'
        more?: {
            @ui.form.action 'call', 'Call'
            callAction: ui.action
        }
    }

    rows: {
        @ui.form.action 'rowAction', 'Row'
        rowAction: ui.action
    }[]

    @meta.label 'Parent'
    parent?: SectionActionsForm
}

// ── Server-managed db fields (derived / version / default) ───

/// `customerId` is a REQUIRED `@db.column.derived` field, computed from a
/// `@db.json` leaf. `@meta.required` would normally demand a value.
@db.table 'derived_rows'
export interface DerivedRow {
    @meta.id
    id: number

    name: string

    @db.json
    payload: {
        customer: {
            id: string
        }
    }

    @meta.required
    @db.column.derived
    customerId: DerivedRow.payload.customer.id

    @db.default.now
    createdAt: number.timestamp

    @db.column.version
    version: number
}

@meta.label 'Not yet'
type NotYet = 'not_yet'

/// A day or a word for none.
export interface DayOrWord {
    day: string.day | NotYet
    date: string.date | number
}
