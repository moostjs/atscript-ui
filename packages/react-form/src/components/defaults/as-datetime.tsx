import { AsDateField, type AsDateProps } from "../internal/as-date-field";

/** A date with a time, in the browser's own input. */
export function AsDatetime(props: AsDateProps) {
  return <AsDateField {...props} kind="datetime" />;
}
