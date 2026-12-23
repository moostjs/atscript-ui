import { AsDateField, type AsDateProps } from "../internal/as-date-field";

/** A time of day, in the browser's own input. */
export function AsTime(props: AsDateProps) {
  return <AsDateField {...props} kind="time" />;
}
