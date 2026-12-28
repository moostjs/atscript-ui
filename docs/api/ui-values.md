---
description: The functions of @atscript/ui for values and texts - words for a value, exact numbers, money and units, dates and time zones, and translated texts.
package: "@atscript/ui"
outline: [2, 3]
---

# Values & Texts

These functions of [`@atscript/ui`](/api/ui) turn a stored value into what people read, and back. Fields and cells use them, so a component of your own shows the same.

```ts
import { displayValue, formatDecimalForDisplay, toDate } from "@atscript/ui";

displayValue({ options: [{ key: "open", label: "Open" }] }, "open"); // "Open"
formatDecimalForDisplay({ value: "1234.5", currency: "EUR", locale: "en-US" }); // "€1,234.50"
toDate("2026-10-05"); // { date: 2026-10-05T00:00:00Z, dateOnly: true }
```

## Words for a value

### `displayValue()` {#displayvalue}

```typescript
function displayValue(
  holder: { options?: readonly TFormEntryOptions[] },
  value: unknown,
  opts?: DisplayValueOptions,
): string | undefined;
```

The words for a value: the label of its option, else Yes or No for a boolean, else a code with its text, `Acme (3)`. `undefined` when none of them applies: show the value as it is. `holder` is a column, or `{ options }`.

#### `DisplayValueOptions`

| Option        | Default                 | Meaning                                                                                                                                       |
| ------------- | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| `valueText`   | none                    | A function that returns the text of the dictionary, from [`valueHelpText()`](/api/ui-value-help#valuehelptext). It is called only when needed |
| `siblingText` | none                    | The text that the row itself has (`@ui.valueLabel`). It wins over `valueText`, also when it is empty: then the code stands alone              |
| `keyText`     | the code                | The code as you want it written                                                                                                               |
| `t`           | the language of the app | The texts for Yes and No                                                                                                                      |

```ts fragment
const words = displayValue(column, row.customerId, {
  valueText: () => valueHelpText(column.valueHelpInfo!, row.customerId),
});
```

### `arrangeText()` {#arrangetext}

```typescript
type ValueLabelArrangement = "textKey" | "keyText" | "text";

function arrangeText(key: string, text: unknown, arrangement?: ValueLabelArrangement): string;
```

Puts a code and its text together: `"textKey"` gives `Acme (3)`, `"keyText"` gives `3 (Acme)`, `"text"` gives `Acme`. Default `"textKey"`. Without a text, or when both are the same, you get the code, without a code `""`. Guide: [Codes with a Text](/forms/reference-texts).

```typescript
/** A value as a code: a text that is not empty, or a number. `undefined` for anything else. */
function codeOf(value: unknown): string | undefined;

/** The `@ui.valueLabel` of a field. */
function valueLabelOf(prop: TAtscriptAnnotatedType): ValueLabel | undefined;

interface ValueLabel {
  /** The field that has the text. */
  field: string;
  arrangement: ValueLabelArrangement;
}
```

## Exact numbers {#exact-numbers}

A `decimal` and a `long` are [texts](https://atscript.dev/packages/typescript/exact-numbers), because a JavaScript number keeps only about 15 digits. Do not put them through `Number()`.

```typescript
/** Whether a text is a plain number: `"12"`, `"-0.5"`, `"1e3"`. Not `"1_000"` or `"Infinity"`. */
function isNumericText(raw: string): boolean;

/** A typed text as a value of a column; `undefined` when it is none. */
function coerceNumericText(raw: string, valueKind?: ColumnValueKind): string | number | undefined;

/** Compares two of them: below 0, `0`, or above 0. `NaN` when one is no number. */
function compareExact(a: unknown, b: unknown): number;
```

`coerceNumericText()` goes by the [kind of the column](/api/ui-tables#columnvaluekind). An `"integer"` takes only whole numbers. A `"decimal"` stays a text, and so does a `"long"`: `" +007 "` becomes `"7"`, and a number beyond 64 bits is refused. For any other kind you get a number.

## Decimals and money {#decimals-and-money}

### `formatDecimalForDisplay()` {#formatdecimalfordisplay}

```typescript
function formatDecimalForDisplay(opts: FormatDecimalOptions): string;
```

A decimal as people of a language write it. It works on the text, so no digit is lost. `""` for an empty value; a text that is no number stays as it is.

#### `FormatDecimalOptions`

| Option        | Default                                   | Meaning                                                                                                                            |
| ------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `value`       | required                                  | The number, or its text                                                                                                            |
| `locale`      | that of the browser                       | `"de-DE"`                                                                                                                          |
| `scale`       | all digits of the value                   | Digits after the separator. Missing ones are filled with zeros, more are cut and **not rounded**                                   |
| `currency`    | none                                      | `"EUR"`. **Money is never cut:** `scale` is then the least number of digits, else that of the currency. `"12.505"` stays `$12.505` |
| `unit`        | none                                      | Stands behind the number: `12.5 kg`. Not together with a currency                                                                  |
| `useGrouping` | `true` with a currency, a unit or a scale | Groups the thousands                                                                                                               |

### `parseDecimalInput()` {#parsedecimalinput}

```typescript
function parseDecimalInput(raw: string, locale?: string, currency?: string): string | null;
```

What a user has typed, as a decimal for storing: `"1.234,56"` in German gives `"1234.56"`. `null` when it is no number of this language: `"12,5"` in `en-US` has a wrong group of thousands. It does not limit the digits: use `enforceScale()`. With `currency` it is an amount, and some countries write other separators in amounts.

### Parts of a number {#decimal-parts}

For an input that shows the parts of a number on their own. Without a `locale`, that of the browser counts. With `currency`, the separators are those of an amount.

```typescript
/** Exactly so many digits: fills with zeros, or cuts. `roundHalfUp` rounds. */
function enforceScale(
  s: string,
  scale: number | undefined,
  opts?: { roundHalfUp?: boolean },
): string;

/** `"-12.50"` ↔ `{ sign: "-", integer: "12", decimal: "50" }`. */
function splitDecimalString(s: string): DecimalParts;
function joinDecimalString(parts: DecimalParts): string;
interface DecimalParts {
  sign: "" | "-";
  integer: string;
  decimal: string;
}

/** `"."` or `","`. */
function getDecimalSeparator(locale?: string, currency?: string): string;
/** `","`, `"."`, a space, or `""`. */
function getThousandsSeparator(locale?: string, currency?: string): string;
/** `"1234567"` → `"1,234,567"`, or `"12,34,567"` in India. */
function groupInteger(integer: string, locale?: string, currency?: string): string;

/** The digits of a currency: 2 for EUR, 0 for JPY. `undefined` for an unknown code. */
function getCurrencyDecimals(code: string, locale?: string): number | undefined;
/** The sign of a currency and its place. For an unknown code the code itself, in front. */
function getCurrencyDisplayParts(code: string, locale?: string): CurrencyDisplay;
interface CurrencyDisplay {
  symbol: string;
  position: "prefix" | "suffix";
}
```

### `toMainUnit()`, `toSmallestUnit()` {#tomainunit}

```typescript
function toMainUnit(stored: unknown, digits: number): string | undefined;
function toSmallestUnit(
  main: unknown,
  digits: number,
  opts?: { cut?: boolean },
): string | undefined;
/** The digits of a currency by ISO 4217, the same in every browser. `undefined` for an unknown code. */
function currencyDigits(code: string): number | undefined;
```

For [amounts in cents](/forms/locale#cents): `toMainUnit(1999, 2)` is `"19.99"`, and `toSmallestUnit("19.99", 2)` is `"1999"`. They move the point in the text, so a `long` stays exact. `undefined` for what is no number.

- `toSmallestUnit("19.999", 2)` is `undefined`: there is no such amount in euros. With `cut: true` it is `"1999"`.
- Take the digits from `currencyDigits()`, not from `getCurrencyDecimals()`. That one asks the browser, and browsers do not agree about some currencies, such as `HUF`.

### `extractMeasurement()`, `resolveMeasurement()` {#extractmeasurement}

```typescript
/** Reads the annotations of a field. */
function extractMeasurement(prop: TAtscriptAnnotatedType): MeasurementInfo;
/** The currency, the unit and the digits for the number at `path`. */
function resolveMeasurement(
  info: MeasurementInfo,
  path: string,
  read: (path: string) => unknown,
  locale?: string,
): Measurement;

interface MeasurementInfo {
  /** `@db.amount.currency 'EUR'` or `@db.amount.minor 'EUR'`. */
  currencyCode?: string;
  /** `@db.amount.currency.ref 'currency'` or `@db.amount.minor.ref 'currency'`. */
  currencyRefField?: string;
  /** The number is in cents: `@db.amount.minor`. */
  minor?: true;
  /** The digits of an amount in cents, if the type says them. Otherwise they are those of the currency in the row. */
  minorDigits?: number;
  /** `@db.unit 'kg'`. */
  unitCode?: string;
  /** `@db.unit.ref 'weightUnit'`. */
  unitRefField?: string;
  /** The second number of `@db.column.precision`. */
  precisionScale?: number;
}
interface Measurement {
  currency?: string;
  unit?: string;
  /** The digits to type. */
  scale?: number;
  /** The digits to fill up to where the number is only shown. */
  shownScale?: number;
  /** The digits of an amount in cents. `undefined` while its currency is missing or unknown. */
  minorDigits?: number;
}
```

A column of a table already is a `MeasurementInfo`. `read` returns the value of another field of the same row, for a currency or a unit that stands there. `scale` is the smaller one of the digits of the currency and those that the column stores.

```ts fragment
const read = (path: string) => getByPath({ value: order }, path);
const { currency, unit, shownScale } = resolveMeasurement(column, "total", read, locale);
formatDecimalForDisplay({ value: order.total, locale, currency, unit, scale: shownScale });
```

For an amount in cents, pass `toMainUnit(order.total, minorDigits)` as the `value`.

Guide: [Numbers, Currencies and Units](/forms/locale).

## Dates

### `toDate()` {#todate}

```typescript
function toDate(value: unknown): DateValue | undefined;

interface DateValue {
  date: Date;
  /** A day without a time: write it with `timeZone: "UTC"`. */
  dateOnly: boolean;
}
```

Reads a stored date: a text, milliseconds or a `Date`. `undefined` when it is empty or no date, such as `"2026-02-30"`, and for the moment `0`, which stands for "not set".

- **A day without a time** is the same day everywhere: `2026-10-05`, `10/05/2026` (month first), `05-10-2026` (day first) and `5 October 2026`. `date` is its midnight in UTC, so write it in UTC, or some users see the day before.
- **Anything with a time** is a moment. A form shows it on the clock of the user, a table in the [time zone of its cells](/tables/cells#cell-locale).

```ts fragment
const read = toDate(order.due);
const format = { dateStyle: "medium", timeZone: read?.dateOnly ? "UTC" : timeZone } as const;
const text = read ? new Intl.DateTimeFormat(locale, format).format(read.date) : "";
```

## Texts of the interface

### `AS_UI_MESSAGES` {#as-ui-messages}

```typescript
import { AS_UI_MESSAGES, type AsUiMessageCode } from "@atscript/ui/messages";

const AS_UI_MESSAGES: Readonly<Record<AsUiMessageCode, string>>;
type AsUiMessageCode = keyof typeof AS_UI_MESSAGES;
```

All built-in texts in English, by code: `UI_FORM_ADD` is `"Add {item}"`. They are listed in [UI Text Codes](/api/ui-text-codes). It has a file of its own without other imports, so a server can [register them](/guide/i18n-server).

### `setUiLocale()` {#setuilocale}

```typescript
function setUiLocale(locale: string | undefined, translate?: UiTranslate): void;

/** Returns the finished text, or `undefined` for "no translation". */
type UiTranslate = (
  id: string,
  params: UiTextParams | undefined,
  locale: string | undefined,
) => string | undefined;
/** What `useAsLocale().t` is: the text for a code, with its placeholders filled. */
type UiT = (id: string, params?: UiTextParams) => string;
type UiTextParams = Record<string, unknown>;
```

::: danger Never call it on a server
It sets the language of the whole process, and a server works for many users.
:::

The language and the translations of a page without our Vue or React components. An app with them uses `provideAsLocale()` or `<AsLocaleProvider>` instead, which take the same `translate`. Guide: [Language & Translations](/guide/i18n).

### `formatLocaleOf()` {#formatlocaleof}

```typescript
function formatLocaleOf(
  locale: string | undefined,
  languages?: readonly string[],
): string | undefined;
```

The locale for `Intl` in an app that speaks `locale`: `"de-CH"` for `"de"` in a browser of a Swiss user. Forms and tables write their numbers and dates with it. `languages` are those of the user, by default `navigator.languages`; on a server there are none, and `locale` comes back. `undefined` when there is no locale, or none that `Intl` knows. Guide: [Numbers and dates](/guide/i18n#country).

### `userText()`, `fieldText()` {#usertext}

```typescript
type UserTextT = (text: string) => string | undefined;

function userText<T>(key: string, value: T, t?: UserTextT): T;
function fieldText<K extends keyof AtscriptMetadata>(
  prop: TAtscriptAnnotatedType,
  key: K,
  t?: UserTextT,
): AtscriptMetadata[K] | undefined;
function fieldText(prop: TAtscriptAnnotatedType, key: string, t?: UserTextT): unknown;
```

A text that you wrote into a type, in the language of the user. `fieldText()` reads the annotation of a field, such as `META_LABEL`. `userText()` takes a value that you have already. `t` comes from `useAsModelTexts()`. An annotation that is no text, such as a width, comes back as it is. Guide: [Texts of Your Types](/guide/i18n-types#in-your-own-components). For the value of a field as text there is [`formatFieldValue()`](/api/ui-table#formatfieldvalue).

### `deserializeServedType()`, `markServedType()` {#deserializeservedtype}

```typescript
function deserializeServedType(json: TSerializedAnnotatedType): TAtscriptAnnotatedType;
function markServedType<T extends TAtscriptAnnotatedType>(type: T): T;
```

::: danger Read types only from a server you trust
A type can have functions as text, and a form or a table runs them. See [Security](/forms/dynamic-fields#security).
:::

`deserializeServedType()` makes a type from [the answer of a server](https://atscript.dev/packages/typescript/serialization), such as `meta.type`. When the server has translated it, the type is marked, so that its texts are not translated twice. `markServedType()` sets this mark on a translated type that reaches you in another way. Guide: [Types that a server sends](/guide/i18n-types#served-types).
