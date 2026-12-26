import { useAsFilterValues } from "../../hooks";
import type { AsFilterValueHelpProps } from "../types";
import { ValueHelpTable } from "./value-help-table";

/** The values tab of the filter dialog. */
export function FilterValueHelp(props: AsFilterValueHelpProps) {
  const { pasteNote, ...values } = useAsFilterValues(props);
  return <ValueHelpTable {...values} note={pasteNote} select="multi" />;
}
