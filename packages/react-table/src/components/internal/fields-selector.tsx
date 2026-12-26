import type { ColumnDef } from "@atscript/ui";
import type { AsFieldsSelectorProps } from "../types";
import { OrderableList } from "./orderable-list";

const valueOf = (column: ColumnDef) => column.path;
const labelOf = (column: ColumnDef) => column.label;

/** The columns, or the filter fields, to choose and to order. */
export function FieldsSelector(props: AsFieldsSelectorProps) {
  const { columns, value, onChange, renderLabel, label } = props;
  return (
    <OrderableList
      label={label}
      items={columns}
      getValue={valueOf}
      getLabel={labelOf}
      value={value}
      onChange={onChange}
      renderLabel={renderLabel}
    />
  );
}
