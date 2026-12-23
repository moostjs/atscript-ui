import { useAsFilterValues } from "../../hooks";
import type { AsFilterValueHelpProps } from "../types";
import { ValueHelpTable } from "./value-help-table";

/** The values tab of the filter dialog. */
export function FilterValueHelp(props: AsFilterValueHelpProps) {
  const { table, isDictionary } = useAsFilterValues(props);
  return <ValueHelpTable table={table} isDictionary={isDictionary} select="multi" />;
}
