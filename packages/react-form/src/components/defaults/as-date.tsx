import { AsDateField, type AsDateProps } from "../internal/as-date-field";

/** A date, in the browser's own input. */
export function AsDate(props: AsDateProps) {
  return <AsDateField {...props} kind="date" />;
}
