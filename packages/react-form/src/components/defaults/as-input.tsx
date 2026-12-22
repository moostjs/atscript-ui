import { Adorned } from "../internal/as-adornment-shell";
import { AsInputControl } from "../internal/as-input-control";
import type { TAsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** A text, a password or a textarea. */
export function AsInput(props: TAsComponentProps) {
  return (
    <AsFieldShell {...props}>
      <Adorned props={props}>
        <AsInputControl {...props} />
      </Adorned>
    </AsFieldShell>
  );
}
