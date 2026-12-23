import { memo } from "react";
import type { FormFieldDef } from "@atscript/ui";
import { useAsField, type UseAsFieldOptions } from "../hooks";
import { AsFieldScope } from "./as-field-scope";

export interface AsFieldProps extends UseAsFieldOptions {
  /** The field, from the form's definition: the same object from render to render. */
  field: FormFieldDef;
}

/** One field of the form, rendered with the component the form's `types` / `components` have for it. */
export const AsField = memo(function AsField({ field, ...options }: AsFieldProps) {
  const {
    component: Component,
    position,
    ...props
  } = useAsField(field, {
    followValue: "component",
    ...options,
  });
  if (!Component) {
    return (
      <div className="as-field-missing">
        [{props.label}] No component for type &quot;{field.customType ?? field.type}&quot;
        {field.component && ` (component "${field.component}" not supplied)`}
      </div>
    );
  }
  return (
    <AsFieldScope position={position}>
      <Component {...props} />
    </AsFieldScope>
  );
});
