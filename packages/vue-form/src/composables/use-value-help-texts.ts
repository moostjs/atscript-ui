import type { ClientFactory } from "@atscript/ui";
import { createValueHelpTexts, type UseValueHelpTextsReturn } from "@atscript/ui-core/locale";
import { useAsTexts } from "./use-as-locale";

export type { UseValueHelpTextsReturn } from "@atscript/ui-core/locale";

/**
 * The texts of codes bound to a dictionary, for a Vue host — a table's or a
 * form's root wires them once and hands them to its parts.
 * `clientFactory`: the host's (a table's or a form's), so texts are read the
 * way its pickers search. Call in `setup` (it reads the app's UI texts).
 */
export function useValueHelpTexts(clientFactory?: ClientFactory): UseValueHelpTextsReturn {
  return createValueHelpTexts(useAsTexts(), clientFactory);
}
