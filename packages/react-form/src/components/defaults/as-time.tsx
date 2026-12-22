import { AsDateField, type DateFieldProps } from "../internal/as-date-field";

/** A time of day, in the browser's own input. */
export function AsTime(props: DateFieldProps) {
  return <AsDateField {...props} kind="time" />;
}
