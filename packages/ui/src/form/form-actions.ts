import { isObjectField, type FormDef, type FormFieldDef, type TFormAction } from "./types";
import { getFieldMeta } from "../shared/field-resolver";
import { UI_FORM_ACTION, WF_ACTION_WITH_DATA } from "../shared/annotation-keys";

/** One declared form action: its id and whether it carries form data. */
export interface FormActionInfo {
  id: string;
  withData: boolean;
}

/**
 * Declared actions of a form — the union of `@ui.form.action` ids and
 * `@wf.action.withData` ids across all fields, those inside objects
 * included; not those of an array's rows or a union's variants. `withData` distinguishes a
 * data-carrying workflow action (sends the current form payload) from a plain
 * stateless action. Single source of truth for "what actions can a host fire".
 */
export function getDeclaredFormActions(def: FormDef): FormActionInfo[] {
  const out: FormActionInfo[] = [];
  // The fields of a recursive type are a circle.
  const seen = new Set<FormFieldDef>();
  const collect = (field: FormFieldDef): void => {
    if (seen.has(field)) return;
    seen.add(field);
    const withData = getFieldMeta(field.prop, WF_ACTION_WITH_DATA) as string | undefined;
    if (withData) {
      out.push({ id: withData, withData: true });
      // One action per field; withData wins, as in the server's getFormActions
      // (@atscript/moost-wf). A same-id @ui.form.action only gives the link its
      // label; a different id there is a compile error (wfPlugin).
      return;
    }
    const plain = getFieldMeta(field.prop, UI_FORM_ACTION) as TFormAction | undefined;
    if (plain?.id) out.push({ id: plain.id, withData: false });
    if (isObjectField(field)) field.objectDef.fields.forEach(collect);
  };
  def.fields.forEach(collect);
  return out;
}

/**
 * The declared action `id` of a form ({@link getDeclaredFormActions}) —
 * `undefined` when the form declares none with that id: what a host gates a
 * fired action on, and its `withData` how it is sent.
 */
export function getDeclaredFormAction(def: FormDef, id: string): FormActionInfo | undefined {
  return getDeclaredFormActions(def).find((a) => a.id === id);
}
