import { useMemo } from "react";
import type { UserTextT } from "@atscript/ui";
import { useMaybeFormContext } from "./context";
import { useAsLocale } from "./use-as-locale";
import { useTracked } from "./use-tracked";

/**
 * Translates the model's own texts (labels, hints, option labels) for the form around the
 * caller: what `fieldText`, `userText` and `variantLabel` of `@atscript/ui` take. `undefined`
 * when the server has translated them already.
 */
export function useAsModelTexts(): UserTextT | undefined {
  const { t } = useAsLocale();
  const form = useMaybeFormContext()?.form;
  const served = useTracked(() => !!form && !form.handle.modelT());
  return useMemo(() => (served ? undefined : (t as UserTextT)), [served, t]);
}
