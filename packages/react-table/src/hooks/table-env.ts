import { useMemo } from "react";
import { useAsUnitTexts } from "@atscript/react-form/reactivity";
import type { TableEnv } from "@atscript/ui-core/table";
import { useCellLocaleRefs } from "./use-cell-locale";

/** What a unit of the core takes from the app around it. */
export function useTableEnv(): TableEnv {
  const texts = useAsUnitTexts();
  const cellLocale = useCellLocaleRefs();
  return useMemo(() => ({ texts, cellLocale, removeIcon: "i-as-trash" }), [texts, cellLocale]);
}
