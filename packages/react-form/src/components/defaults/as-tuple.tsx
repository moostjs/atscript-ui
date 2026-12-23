import { clearKeepingFocus } from "@atscript/ui-core/form";
import { useAsFocusFirstAfter, useAsOptionalAddFlow, useAsTuple } from "../../hooks";
import { AsField } from "../as-field";
import { AsStructure, lockedOf } from "../internal/as-structure";
import { AsOptionalClear, AsRemoveButton } from "../internal/header-buttons";
import type { TAsComponentProps } from "../types";

/** A tuple: a section with one field per position. */
export function AsTuple(props: TAsComponentProps) {
  const { field, title, path, isSet, onToggleOptional } = props;
  const { positions, isOptional, clear, fillMissing } = useAsTuple(field);
  const { rootRef, runAndFocusNew } = useAsFocusFirstAfter<HTMLDetailsElement>();
  const { openingSection } = useAsOptionalAddFlow({ path });
  const add = openingSection(() => {
    onToggleOptional?.(true);
    fillMissing();
  });
  const unset = () => void clearKeepingFocus(clear, rootRef.current);
  return (
    <AsStructure
      props={props}
      ref={rootRef}
      defaultOpen={!isOptional}
      onAdd={() => runAndFocusNew(add, 2)}
      actions={
        lockedOf(props) ? undefined : props.onRemove ? (
          <AsRemoveButton {...props} />
        ) : isOptional && isSet ? (
          <AsOptionalClear label={title} onClear={unset} />
        ) : undefined
      }
    >
      {positions.map((position) => (
        <AsField key={position.field.path} {...position} />
      ))}
    </AsStructure>
  );
}
AsTuple.readsValue = false;
