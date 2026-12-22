import { AsDateField, type DateFieldProps } from "../internal/as-date-field";

/** A date with a time, in the browser's own input. */
export function AsDatetime(props: DateFieldProps) {
  return <AsDateField {...props} kind="datetime" />;
}
