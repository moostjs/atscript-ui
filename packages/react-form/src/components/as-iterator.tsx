import type { FormDef, FormFieldDef } from "@atscript/ui";
import { type UseAsFieldOptions } from "../hooks";
import { AsField } from "./as-field";
import { AsFieldScope, type AsFieldScopeProps } from "./as-field-scope";

export interface AsIteratorProps
  extends
    Pick<UseAsFieldOptions, "onRemove" | "canRemove" | "removeLabel">,
    Pick<AsFieldScopeProps, "pathPrefix" | "levels"> {
  /** The definition whose fields to render: the form's, or `objectDef` of an object field. */
  def: FormDef;
  /** Some of its fields only, such as `def.mainFields`. */
  fields?: readonly FormFieldDef[] | undefined;
}

/** The fields of a definition, one `<AsField>` each. */
export function AsIterator({ def, fields, pathPrefix, levels, ...options }: AsIteratorProps) {
  return (
    <AsFieldScope pathPrefix={pathPrefix} levels={levels}>
      {(fields ?? def.fields).map((field) => (
        <AsField key={field.path || field.name} field={field} {...options} />
      ))}
    </AsFieldScope>
  );
}
