import { defineAnnotatedType, type TAnnotatedTypeHandle } from "@atscript/typescript/utils";

/**
 * Builders for the bench's annotated types (the table's `/meta` and the form
 * model), on `defineAnnotatedType` — the runtime shape a compiled `.as` module
 * produces, so the bench needs no atscript build step.
 */

export const $ = defineAnnotatedType;
export type Handle = TAnnotatedTypeHandle;

/** `annotate` with a plain string key (the generated `AtscriptMetadata` keys are not in scope here). */
export function ann(h: Handle, key: string, value: unknown, asArray?: boolean): Handle {
  return h.annotate(key as keyof AtscriptMetadata, value, asArray);
}
export const labelled = (h: Handle, text: string) => ann(h, "meta.label", text);

export const text = (label: string, placeholder?: string) => {
  const h = labelled($().designType("string").tags("string"), label);
  return placeholder ? ann(h, "ui.form.placeholder", placeholder) : h;
};
export const email = (label: string) =>
  labelled($().designType("string").tags("email", "string"), label);
export const num = (label: string) => labelled($().designType("number").tags("number"), label);
export const bool = (label: string) => labelled($().designType("boolean").tags("boolean"), label);
export const date = (label: string) =>
  labelled($().designType("string").tags("date", "string"), label);
export const timestamp = (label: string) =>
  labelled($().designType("number").tags("timestamp", "number"), label);

/** A union of string literals. */
export function literals(label: string, values: readonly string[]): Handle {
  const h = $("union");
  for (const v of values) h.item($().designType("string").value(v).$type);
  return labelled(h, label);
}
