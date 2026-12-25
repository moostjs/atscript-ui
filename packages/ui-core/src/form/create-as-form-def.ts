import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  createFormDef,
  createFormData,
  createFormValueResolver,
  type CreateFormDefOptions,
} from "@atscript/ui";
import { reactive } from "../reactivity";
import { defaultErrors } from "./derived-values";

/**
 * The definition and the data of a form for an ATScript annotated type.
 *
 * @param type - An ATScript annotated type (imported from a `.as` file).
 * @param context - Optional context object forwarded to `@ui.form.fn.value` resolvers during data creation.
 *   Only effective when `@atscript/ui-fns` is installed (dynamic resolver).
 * @param opts - Options for `createFormDef`: `mode: "edit"` for a form that edits a stored row,
 *   `versionColumn`, `metaFields`.
 * @returns `{ def, formData }` for `<AsForm>`: `formData` is the container `{ value }` with the
 *   defaults of a new form. The form edits it in place, and follows what you write into it.
 *   Its type is that of the filled form: a required number, date or reference without a default is
 *   not there until the user has filled it.
 */
export function createAsFormDef<T extends TAtscriptAnnotatedType>(
  type: T,
  context?: Record<string, unknown>,
  opts?: CreateFormDefOptions,
) {
  const def = createFormDef(type, opts);
  const resolver = createFormValueResolver(undefined, context);
  const formData = reactive(createFormData(type, resolver, { onError: defaultErrors() }));
  return { def, formData };
}
