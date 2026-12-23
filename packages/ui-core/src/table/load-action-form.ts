import type { ClientLike } from "@atscript/db-client";
import {
  createFormData,
  createFormDef,
  markServedType,
  type FormDef,
  type UiTexts,
} from "@atscript/ui";
import { defaultErrors } from "../form/derived-values";

/**
 * Load an action's input form. Imported on demand by the table state
 * (`createActionForm`): the form builder stays out of a table's first load,
 * like the stock dialog's `@atscript/vue-form` runtime. `null` when the
 * server has no form for it.
 */
export async function loadActionForm(
  client: ClientLike,
  name: string,
  texts: UiTexts,
  locale: string | undefined,
): Promise<{ def: FormDef; data: { value: Record<string, unknown> } } | null> {
  const annotated = await client.getActionForm(name);
  if (annotated === null) return null;
  // The form's own served texts (translated expression literals), in the
  // client's locale. Optional: a missing or failing lookup never blocks the form.
  const served = await client.getActionFormTexts?.(name).catch(() => undefined);
  // Merged only while the app still shows that locale (a switch without a
  // remount keeps the table's client on the old one).
  if (locale === texts.locale()) texts.merge(locale, served);
  // The schema is translated by the server when it carries `$i18n`: the form
  // (and its title) must not translate it again with the app's `t`.
  if (served !== undefined) markServedType(annotated);
  return {
    def: createFormDef(annotated),
    data: createFormData(annotated, undefined, { onError: defaultErrors() }) as {
      value: Record<string, unknown>;
    },
  };
}
