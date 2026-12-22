import { useAsDate, type UseAsDateOptions } from "../../hooks/use-as-number";
import { AsFieldShell } from "../defaults/as-field-shell";
import type { TAsComponentProps } from "../types";
import { Adorned } from "./as-adornment-shell";
import { controlProps } from "./control-props";

export type DateFieldProps = TAsComponentProps<string | number | null>;

/** The field of a date, a date with a time, or a time. */
export function AsDateField({
  kind,
  ...props
}: DateFieldProps & Pick<UseAsDateOptions<unknown>, "kind">) {
  return (
    <AsFieldShell {...props}>
      <Adorned props={props}>
        <DateControl {...props} kind={kind} />
      </Adorned>
    </AsFieldShell>
  );
}

function DateControl({ kind, ...props }: DateFieldProps & Pick<UseAsDateOptions<unknown>, "kind">) {
  const inputProps = useAsDate({ ...props, kind });
  return (
    <input
      {...controlProps(props)}
      {...inputProps}
      placeholder={props.placeholder}
      readOnly={props.readonly}
    />
  );
}
