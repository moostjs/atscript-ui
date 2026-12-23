import type { AsCellComponentProps } from "../types";
import { AsCellUnion } from "./as-cell-union";

/** A cell with an object: a button that shows its JSON. */
export function AsCellJson(props: AsCellComponentProps) {
  const { value, cellProps } = props;
  if (!value || typeof value !== "object") return <td {...cellProps} />;
  return <AsCellUnion {...props} />;
}
