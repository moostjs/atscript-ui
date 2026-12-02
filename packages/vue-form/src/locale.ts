// `@atscript/vue-form/locale` — the locale provider on its own: reading the
// app's UI texts — and the dictionary texts of codes, in the app's locale
// (since 0.1.207) — from another package (a table, a workflow form) does not
// pull the form components in.
export {
  getAsServedTexts,
  injectAsTexts,
  provideAsLocale,
  provideAsServedTexts,
  useAsLocale,
  useAsTexts,
  useUiLocaleKey,
} from "./composables/use-as-locale";
export type { AsServedTexts, UseAsLocaleReturn } from "./composables/use-as-locale";
export { useValueHelpTexts } from "./composables/use-value-help-texts";
export type { UseValueHelpTextsReturn } from "./composables/use-value-help-texts";
