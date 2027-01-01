import { useEffect, useId, useRef, type ClipboardEvent, type KeyboardEvent } from "react";
import {
  AsPickerPopup,
  focusQuietly,
  isComposing,
  useAsPicker,
  useAsTextInput,
} from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import { isQuietFocus, keepTabInDialog } from "@atscript/ui-core/form";
import { focusBesideChips } from "@atscript/ui-core/table";
import { columnFilterKind, isTemporalKind } from "@atscript/ui-table";
import {
  useAsDragScroll,
  useAsFilterField,
  useAsFullNames,
  type UseAsFilterFieldReturn,
} from "../../hooks";
import { FilterDropdown } from "../internal/filter-dropdown";
import type { AsFilterFieldProps } from "../types";

/**
 * The inline filter of a column: chips, and an input that takes a value or an operator (`>5`,
 * `!=Active`, `<empty>`), with a dropdown of the column's values when it has them. F4 opens the
 * filter dialog, Backspace takes the last chip, with Ctrl or Cmd all of them.
 */
export function AsFilterField({ column }: AsFilterFieldProps) {
  const { t } = useAsLocale();
  const field = useAsFilterField(column);
  const { loadingMetadata, hasPicker } = field;
  const inputId = useId();
  useAsFullNames();
  return (
    <div className="as-filter-field-box">
      <div className="as-filter-field" aria-disabled={loadingMetadata || undefined}>
        <label htmlFor={inputId} className="as-filter-field-label" data-as-name="">
          {column.label}
        </label>
        <div className="as-filter-field-body">
          {loadingMetadata ? (
            <div className="as-filter-field-loading">
              <span className="as-filter-field-loading-icon" aria-hidden="true" />
            </div>
          ) : hasPicker ? (
            <WithDropdown column={column} field={field} inputId={inputId} />
          ) : (
            <Typed column={column} field={field} inputId={inputId} />
          )}
          <button
            type="button"
            className="as-filter-field-f4"
            // F4 is its key: Tab goes from field to field.
            tabIndex={-1}
            aria-label={t("UI_FILTER_OPEN_DIALOG")}
            title={t("UI_FILTER_OPEN_DIALOG")}
            onClick={field.openDialog}
          >
            <span className="i-as-value-help" aria-hidden="true" />
          </button>
        </div>
      </div>
      <Note field={field} inputId={inputId} />
    </div>
  );
}

/** What a paste did, with its undo, and why a link lacks the filter. */
function Note({ field, inputId }: Omit<ControlProps, "column">) {
  const { t } = useAsLocale();
  const { pasteResult, linkNote } = field;
  /** The buttons go with the message: the focus goes to the input, whose list stays closed. */
  const act = (action: () => void) => () => {
    focusQuietly(document.querySelector<HTMLInputElement>(`#${CSS.escape(inputId)}`));
    action();
  };
  return (
    <div className="as-filter-field-note">
      <span role="status" className="as-filter-note">
        {pasteResult?.message}
      </span>
      {pasteResult?.canUndo && (
        <button type="button" className="as-filter-note-btn" onClick={act(field.undoPaste)}>
          {t("UI_FILTER_PASTE_UNDO")}
        </button>
      )}
      {pasteResult?.canUseAsOne && (
        <button type="button" className="as-filter-note-btn" onClick={act(field.pasteAsOne)}>
          {t("UI_FILTER_PASTE_WHOLE")}
        </button>
      )}
      <span role="status" className="as-filter-note">
        {linkNote}
      </span>
    </div>
  );
}

interface ControlProps extends AsFilterFieldProps {
  field: UseAsFilterFieldReturn;
  inputId: string;
}

/** The chips and the keys that both kinds of field have. */
function useChips(field: UseAsFilterFieldReturn) {
  const { ref, scrollToEnd } = useAsDragScroll();
  const count = field.chips.length;
  const before = useRef(count);
  useEffect(() => {
    if (count > before.current) scrollToEnd();
    before.current = count;
  }, [count, scrollToEnd]);
  return {
    chipsRef: ref,
    scrollToEnd,
    onPaste: (event: ClipboardEvent) => {
      if (field.paste(event.clipboardData.getData("text"))) event.preventDefault();
    },
    onKey: (event: KeyboardEvent) => {
      if (field.onPasteKey(event)) return;
      const all = event.ctrlKey || event.metaKey;
      // Held down to delete the typed words, it leaves the chips.
      if (event.key === "Backspace" && !(all && event.repeat)) field.removeLast(all);
      if (event.key !== "F4") return;
      event.preventDefault();
      field.openDialog();
    },
  };
}

/** A field with a text input alone. */
function Typed({ column, field, inputId }: ControlProps) {
  const { t } = useAsLocale();
  const { chipsRef, scrollToEnd, onKey, onPaste } = useChips(field);
  const text = useAsTextInput(field.search, field.setSearch);
  const isTemporal = isTemporalKind(columnFilterKind(column));
  // Beside a chip there is no room for how a date is written, and one is there to be seen.
  const example =
    isTemporal && field.chips.length === 0 ? t("UI_FILTER_DATE_PLACEHOLDER") : undefined;
  return (
    <div className="as-filter-field-input" onClick={focusBesideChips}>
      <Chips field={field} chipsRef={chipsRef} />
      <input
        {...text.inputProps}
        id={inputId}
        className="as-filter-field-search"
        placeholder={field.hint ?? example}
        title={field.hint}
        readOnly={field.locked}
        onKeyDown={(event) => {
          onKey(event);
          // The dropdown of the field before may be fading out, and has the say until then.
          keepTabInDialog(event.nativeEvent);
          if (event.key !== "Enter" || isComposing(event)) return;
          event.preventDefault();
          field.commitTyped();
        }}
        onPaste={onPaste}
        onFocus={scrollToEnd}
      />
    </div>
  );
}

/** A field with the column's values below it. */
function WithDropdown({ column, field, inputId }: ControlProps) {
  const { chipsRef, scrollToEnd, onKey, onPaste } = useChips(field);
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const { isOpen, openPicker, rowValueFn, shown } = field;
  const close = () => field.setOpen(false);
  const list = useAsPicker({
    items: shown,
    getKey: (row) => String(rowValueFn(row)),
    isSelected: field.isPicked,
    onPick: field.toggle,
    open: isOpen,
    onOpenChange: (next) => (next ? openPicker() : close()),
    multiple: true,
    pending: field.pending,
    // Typed text the list does not show, or not yet, is a condition: an operator, a value by its key.
    onEnter: field.commitTyped,
  });
  const text = useAsTextInput(field.search, (typed) => {
    field.setSearch(typed);
    if (!isOpen) openPicker();
    list.markFirst();
  });
  const control = (
    <div
      ref={anchor}
      className="as-filter-field-input"
      onClick={(event) => {
        openPicker();
        // A press beside the input is one on the field.
        if (event.target !== input.current) focusQuietly(input.current);
      }}
    >
      <Chips field={field} chipsRef={chipsRef} />
      <input
        {...list.inputProps}
        {...text.inputProps}
        ref={input}
        id={inputId}
        type="text"
        className="as-filter-field-search"
        onKeyDown={(event) => {
          onKey(event);
          list.inputProps.onKeyDown(event);
          if (event.key !== "Enter" || event.defaultPrevented || isComposing(event)) return;
          if (field.commitTyped()) event.preventDefault();
        }}
        onPaste={onPaste}
        onFocus={() => {
          if (!isQuietFocus()) openPicker();
          scrollToEnd();
        }}
      />
    </div>
  );
  return (
    <AsPickerPopup
      open={isOpen}
      onClose={close}
      anchor={control}
      anchorRef={anchor}
      inputRef={input}
      className="as-filter-field-dropdown"
      align="start"
    >
      <FilterDropdown column={column} field={field} list={list} />
    </AsPickerPopup>
  );
}

function Chips(props: {
  field: UseAsFilterFieldReturn;
  chipsRef: (element: HTMLElement | null) => void;
}) {
  const { field, chipsRef } = props;
  const { t } = useAsLocale();
  return (
    <div ref={chipsRef} className="as-filter-field-chips">
      {field.chips.map((chip) => (
        <span key={chip.key} className="as-filter-field-chip" data-as-name-box="">
          {chip.count ? (
            <button
              type="button"
              tabIndex={-1}
              className="as-filter-field-chip-open"
              data-as-name=""
              onClick={(event) => {
                event.stopPropagation();
                field.openDialog();
              }}
            >
              {chip.label}
            </button>
          ) : (
            <span className="as-filter-field-chip-text" data-as-name="">
              {chip.label}
            </span>
          )}
          <span
            className="as-filter-field-chip-remove"
            role="button"
            tabIndex={-1}
            aria-label={`${t("UI_REMOVE")} ${chip.label}`}
            onClick={(event) => {
              // Not a click on the field, which opens the dropdown.
              event.stopPropagation();
              event.preventDefault();
              field.removeChip(chip);
            }}
          >
            <span className="i-as-close" aria-hidden="true" />
          </span>
        </span>
      ))}
    </div>
  );
}
