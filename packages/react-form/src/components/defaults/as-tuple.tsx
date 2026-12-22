import { useAsFocusFirstAfter, useAsOptionalAddFlow } from "../../hooks/use-as-focus";
import { useAsTuple } from "../../hooks/use-as-structures";
import { AsField } from "../as-field";
import { AsStructure, lockedOf } from "../internal/as-structure";
import { AsOptionalClear } from "../internal/header-buttons";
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
  return (
    <AsStructure
      props={props}
      ref={rootRef}
      defaultOpen={!isOptional}
      onAdd={() => runAndFocusNew(add, 2)}
      actions={
        isOptional && isSet && !lockedOf(props) && <AsOptionalClear label={title} onClear={clear} />
      }
    >
      {positions.map((position) => (
        <AsField key={position.field.path} {...position} />
      ))}
    </AsStructure>
  );
}
AsTuple.readsValue = false;
