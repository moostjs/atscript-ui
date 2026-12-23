// `@atscript/react-form/locale`: the locale provider on its own, for a package that needs the
// app's texts and none of the form's components.
export {
  AsLocaleProvider,
  getAsServedTexts,
  useAsLocale,
  useAsUnitTexts,
  useValueHelpTexts,
  type AsLocaleProviderProps,
  type AsServedTexts,
  type UseAsLocaleReturn,
} from "./hooks/use-as-locale";
export type { UseValueHelpTextsReturn } from "@atscript/ui-core/locale";
export { useAsModelTexts } from "./hooks/use-as-model-texts";
