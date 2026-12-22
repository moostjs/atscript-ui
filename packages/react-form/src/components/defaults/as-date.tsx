import { AsDateField, type DateFieldProps } from "../internal/as-date-field";

/** A date, in the browser's own input. */
export function AsDate(props: DateFieldProps) {
  return <AsDateField {...props} kind="date" />;
}
