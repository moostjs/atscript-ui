import { isObjectField } from "@atscript/ui";
import { clearKeepingFocus } from "@atscript/ui-core/form";
import { useAsFocusFirstAfter, useAsOptionalAddFlow } from "../../hooks";
import { cx } from "../../class-names";
import { AsIterator } from "../as-iterator";
import { AsStructure, lockedOf } from "../internal/as-structure";
import { AsOptionalClear, AsRemoveButton } from "../internal/header-buttons";
import type { AsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

/** An object: the form's own as a title and a grid of its fields, any other one as a section. */
export function AsObject(props: AsComponentProps) {
  if ((props.level ?? 0) <= 0) return <RootObject {...props} />;
  if (props.optional && !props.isSet && !props.onToggleOptional) return <Absent {...props} />;
  return <ObjectSection {...props} />;
}
AsObject.readsValue = false;

const objectDefOf = ({ field }: AsComponentProps) =>
  isObjectField(field) ? field.objectDef : undefined;

function RootObject(props: AsComponentProps) {
  const { title, description, className } = props;
  const def = objectDefOf(props);
  return (
    <>
      {title && <h2 className="as-form-title">{title}</h2>}
      {description && <p className="as-form-description">{description}</p>}
      {def && (
        <div className={cx("as-form-grid", className)}>
          {/* The form renders the others (`@ui.form.pushDown`) below its submit button. */}
          <AsIterator def={def} fields={def.mainFields} />
        </div>
      )}
    </>
  );
}

/** Not there, and not to be added: "Not set", as a read-only field. */
const Absent = (props: AsComponentProps) => (
  <AsFieldShell {...props} label={props.title} optionalMode="technical" />
);

function ObjectSection(props: AsComponentProps) {
  const { title, path, arrayIndex, optional, isSet, onRemove, onToggleOptional } = props;
  const { rootRef, runAndFocusNew } = useAsFocusFirstAfter<HTMLDetailsElement>();
  const { openingSection } = useAsOptionalAddFlow({ path });
  const locked = lockedOf(props);
  const def = objectDefOf(props);
  const unset = () => void clearKeepingFocus(() => onToggleOptional?.(false), rootRef.current);
  return (
    <AsStructure
      props={props}
      ref={rootRef}
      defaultOpen={arrayIndex !== undefined}
      // Two renders: the section, then its open body.
      onAdd={() =>
        runAndFocusNew(
          openingSection(() => onToggleOptional?.(true)),
          2,
        )
      }
      actions={
        locked ? undefined : onRemove ? (
          <AsRemoveButton {...props} />
        ) : optional && isSet ? (
          <AsOptionalClear label={title} onClear={unset} />
        ) : undefined
      }
    >
      {def && <AsIterator def={def} />}
    </AsStructure>
  );
}
