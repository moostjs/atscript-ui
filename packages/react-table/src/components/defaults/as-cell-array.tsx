import type { AsCellComponentProps } from "../types";
import { AsCellUnion } from "./as-cell-union";

/** A cell with a list: its items as chips, or as JSON on demand when they are no texts. */
export function AsCellArray(props: AsCellComponentProps) {
  return Array.isArray(props.value) ? <AsCellUnion {...props} /> : <td {...props.cellProps} />;
}
