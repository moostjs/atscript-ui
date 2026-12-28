type Written = [label: string, typed: string, stored: unknown, shown: string[]];

/**
 * What a form writes and reads: for an app in `app` and a browser in `languages`. The texts are
 * typed or pasted. A field of `CountryForm` shows what is before and after its decimal sign.
 */
export const COUNTRIES: { app: string; languages: string[]; written: Written[] }[] = [
  {
    app: "de",
    languages: ["de-CH"],
    written: [
      ["Cents", "1'234.56", 123456, ["1’234", "56"]],
      ["Cents", "1234.5", 123450, ["1’234", "50"]],
      ["Cents", "€ 1’234.56", 123456, ["1’234", "56"]],
      ["Cents", "1.234,56", 123456, ["1’234", "56"]],
      ["Price", "1’234.56", "1234.56", ["1’234", "56"]],
      ["Weight", "1'234.5", "1234.500", ["1’234", "500"]],
      ["Length", "1’234.5 m", 1234.5, ["1234.5"]],
    ],
  },
  {
    // Austria writes 1 234,5 kg and € 1.234,50.
    app: "de",
    languages: ["de-AT"],
    written: [
      ["Cents", "1.234,56", 123456, ["1.234", "56"]],
      ["Price", "1.234", "1234.00", ["1.234", "00"]],
      ["Weight", "1.234,5", "1234.500", ["1 234", "500"]],
      ["Weight", "1.234", "1234.000", ["1 234", "000"]],
      ["Length", "1.234", 1234, ["1234"]],
    ],
  },
  {
    app: "en",
    languages: ["nl-NL", "en-NL"],
    written: [
      ["Cents", "1,234.56", 123456, ["1,234", "56"]],
      ["Price", "1,234", "1234.00", ["1,234", "00"]],
      ["Weight", "1.234,5", "1234.500", ["1.234", "500"]],
    ],
  },
  {
    app: "de-DE",
    languages: ["de-CH"],
    written: [
      ["Cents", "1.234,56", 123456, ["1.234", "56"]],
      ["Weight", "1.234,5", "1234.500", ["1.234", "500"]],
    ],
  },
];

/** The apostrophe and the space of Switzerland and Austria are not the same in every version of `Intl`. */
export const plainSigns = (text: string) =>
  text.replaceAll("'", "’").replaceAll(/[\u00A0\u202F]/g, " ");
