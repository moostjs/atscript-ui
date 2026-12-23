import { ROW_ACTIONS_TYPE } from "@atscript/ui-core/table";
import { AsCellArray } from "../components/defaults/as-cell-array";
import { AsCellDate } from "../components/defaults/as-cell-date";
import { AsCellJson } from "../components/defaults/as-cell-json";
import { AsCellNumber } from "../components/defaults/as-cell-number";
import { AsCellUnion } from "../components/defaults/as-cell-union";
import { AsRowActions } from "../components/defaults/as-row-actions";
import { AsTableCellValue } from "../components/defaults/as-table-cell-value";
import type { AsCellTypeComponents } from "../components/types";
import { markOurs } from "../components/internal/own-cells";

/**
 * Our component for the cells of every type, for the `types` of `<AsTableRoot>`. Make it once,
 * outside your components, and add your own: `{ ...createDefaultCellTypes(), status: Badge }`.
 */
export function createDefaultCellTypes(): AsCellTypeComponents {
  const types: AsCellTypeComponents = {
    text: AsTableCellValue,
    number: AsCellNumber,
    boolean: AsTableCellValue,
    date: AsCellDate,
    datetime: AsCellDate,
    relative: AsCellDate,
    array: AsCellArray,
    object: AsCellJson,
    union: AsCellUnion,
    enum: AsTableCellValue,
    ref: AsTableCellValue,
    [ROW_ACTIONS_TYPE]: AsRowActions,
  };
  markOurs(Object.values(types));
  return types;
}
