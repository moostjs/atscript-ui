import { memo, useCallback, useRef, type RefObject } from "react";
import { clearKeepingFocus, ignoreHeldEnter, removeRowKeepingFocus } from "@atscript/ui-core/form";
import {
  type AsArrayRow,
  useAsArray,
  useAsDropdown,
  useAsFocusFirstAfter,
  useAsLocale,
  useAsOptionalAddFlow,
} from "../../hooks";
import { AsField } from "../as-field";
import { AsStructure, lockedOf } from "../internal/as-structure";
import { VariantMenu } from "../internal/as-variant-picker";
import { AsArrayClear, AsOptionalClear, AsRemoveButton } from "../internal/header-buttons";
import type { TAsComponentProps } from "../types";

/** An array: a section with its rows, each with a button to remove it, and one to add another. */
export function AsArray(props: TAsComponentProps) {
  const { field, title, path, onToggleOptional } = props;
  const { t } = useAsLocale();
  const itemName = props.singularLabel ?? t("UI_ITEM");
  const array = useAsArray(field, { itemName });
  const { rows, variants, isOptional, canAdd, canRemove, removeLabel, addItem } = array;
  const { rootRef, runAndFocusNew } = useAsFocusFirstAfter<HTMLDetailsElement>();
  const { openingSection } = useAsOptionalAddFlow({ path });
  const {
    ref: menuRef,
    isOpen,
    toggle,
    select,
  } = useAsDropdown<HTMLDivElement>({
    locked: !canAdd,
  });
  const addRow = useRef<HTMLDivElement>(null);
  const locked = lockedOf(props);

  const add = (variant?: number) => runAndFocusNew(openingSection(() => addItem(variant)));
  // The first row too, so that there is something to type into.
  const addFirst = openingSection(() => {
    onToggleOptional?.(true);
    addItem();
  });
  const clear = () =>
    void clearKeepingFocus(array.clear, rootRef.current, () => addButtonOf(addRow));
  const ofUnion = variants.length > 0;
  const addButton = (
    <button
      type="button"
      className="as-array-add-btn"
      disabled={!canAdd}
      aria-expanded={ofUnion ? isOpen : undefined}
      onKeyDown={(event) => ignoreHeldEnter(event.nativeEvent)}
      onClick={ofUnion ? toggle : () => add()}
    >
      {array.addLabel || t("UI_FORM_ADD", { item: itemName })}
    </button>
  );
  return (
    <AsStructure
      props={props}
      ref={rootRef}
      defaultOpen={!isOptional}
      onAdd={() => runAndFocusNew(addFirst, 2)}
      badges={
        <span className="as-array-items-chip">
          {t(rows.length === 1 ? "UI_FORM_ITEMS_COUNT_ONE" : "UI_FORM_ITEMS_COUNT", {
            count: rows.length,
          })}
        </span>
      }
      actions={
        <>
          {isOptional
            ? !locked && <AsOptionalClear label={title} onClear={clear} />
            : !array.isEmpty && <AsArrayClear label={title} disabled={locked} onClear={clear} />}
          {props.onRemove && !locked && <AsRemoveButton {...props} />}
        </>
      }
    >
      {rows.map(({ key, ...row }) => (
        <Row key={key} {...row} canRemove={canRemove} removeLabel={removeLabel} addRow={addRow} />
      ))}
      <div ref={addRow} className="as-array-add-row">
        {ofUnion ? (
          <div ref={menuRef} className="as-dropdown">
            {addButton}
            {isOpen && (
              <VariantMenu variants={variants} onPick={(variant) => select(() => add(variant))} />
            )}
          </div>
        ) : (
          addButton
        )}
      </div>
    </AsStructure>
  );
}
AsArray.readsValue = false;

interface RowProps extends Omit<AsArrayRow, "key"> {
  canRemove: boolean;
  removeLabel: string | undefined;
  addRow: RefObject<HTMLElement | null>;
}

const Row = memo(function Row({ field, index, remove, canRemove, removeLabel, addRow }: RowProps) {
  const removeAndFocus = useCallback(() => {
    void removeRowKeepingFocus(remove, index, {
      rows: () => rowsOf(addRow),
      removeButton,
      addButton: () => addButtonOf(addRow),
    });
  }, [remove, index, addRow]);
  return (
    <AsField
      field={field}
      arrayIndex={index}
      onRemove={removeAndFocus}
      canRemove={canRemove}
      removeLabel={removeLabel}
    />
  );
});

type AddRow = RefObject<HTMLElement | null>;

const addButtonOf = (addRow: AddRow) => addRow.current?.querySelector("button");

/** The elements of the rows above the add button. Of a row with several, the one with its button. */
function rowsOf(addRow: AddRow): Element[] {
  return [...(addRow.current?.parentElement?.children ?? [])].filter(removeButton);
}

/** The button in the header of a row's field shell or section, not one of a field inside it. */
function removeButton(row: Element): HTMLElement | undefined {
  return [...row.querySelectorAll<HTMLElement>(".as-field-remove-btn")].find(
    (button) => button.closest(".as-default-field, details") === row,
  );
}
