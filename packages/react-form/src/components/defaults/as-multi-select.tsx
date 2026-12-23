import { useLayoutEffect, useRef, useState } from "react";
import {
  deepEqual,
  heldOptions,
  matchingOptions,
  optKey,
  optLabel,
  optionValue,
  type TFormEntryOptions,
} from "@atscript/ui";
import { isQuietFocus, pressKeepingFocus } from "@atscript/ui-core/form";
import { useAsControlUse, useAsLocale, useAsPicker, useAsTags, useAsTextInput } from "../../hooks";
import { AsPickerPopup, type AsPickerPopupProps } from "../as-picker-popup";
import { controlProps } from "../internal/control-props";
import type { TAsComponentProps } from "../types";
import { AsFieldShell } from "./as-field-shell";

type Item = string | number;

export interface AsMultiSelectProps extends TAsComponentProps<Item[]> {
  /** The element the list is put in. Default: in place, below the input. */
  popupContainer?: AsPickerPopupProps["container"];
}

/** Several of the options, as chips with a searchable list; or tags the user types (`@ui.form.type 'tags'`). */
export function AsMultiSelect(props: AsMultiSelectProps) {
  return (
    <AsFieldShell {...props} fieldClass="as-multi-select-field">
      {props.field.customType === "tags" ? <Tags {...props} /> : <Options {...props} />}
    </AsFieldShell>
  );
}

function Chip({
  label,
  marked,
  disabled,
  onRemove,
}: {
  label: string;
  marked?: boolean;
  disabled?: boolean;
  onRemove: () => void;
}) {
  const { t } = useAsLocale();
  return (
    <span className="as-multi-select-chip" data-state={marked ? "active" : undefined}>
      <span className="as-multi-select-chip-label">{label}</span>
      <button
        type="button"
        className="as-multi-select-chip-remove"
        // Not a stop of Tab: Backspace removes a tag, and the list, which Tab opens, takes an option back.
        tabIndex={-1}
        disabled={disabled}
        aria-label={t("UI_FORM_REMOVE_VALUE", { value: label })}
        onClick={(event) => {
          event.stopPropagation();
          onRemove();
        }}
      >
        <span className="i-as-close" aria-hidden="true" />
      </button>
    </span>
  );
}

/** The chips and the input behind them. A press that takes its button away, or disables it, leaves the focus there. */
function useChips() {
  const anchor = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const press = (action: () => void, index?: number) => {
    const buttons = () =>
      anchor.current?.querySelectorAll<HTMLElement>(".as-multi-select-chip-remove");
    const chip = index === undefined ? undefined : { index, buttons };
    void pressKeepingFocus(action, () => input.current, chip);
  };
  return { anchor, input, press };
}

function Tags(props: AsMultiSelectProps) {
  const { disabled, readonly, placeholder } = props;
  const { tags, marked, remove, inputProps } = useAsTags(props);
  const { anchor, input, press } = useChips();
  return (
    <div ref={anchor} className="as-multi-select-anchor">
      {tags.map((tag, index) => (
        // Tags may repeat, and have no other identity than their place.
        <Chip
          key={index}
          label={String(tag)}
          marked={index === marked}
          disabled={disabled || readonly}
          onRemove={() => press(() => remove(index), index)}
        />
      ))}
      <input
        {...controlProps(props)}
        {...(readonly ? { value: "" } : inputProps)}
        ref={input}
        name={undefined}
        type="text"
        autoComplete="off"
        className="as-multi-select-input"
        placeholder={tags.length ? "" : placeholder}
        readOnly={readonly}
      />
    </div>
  );
}

const NO_OPTIONS: TFormEntryOptions[] = [];
const itemOf = (option: TFormEntryOptions) => optionValue(option) as Item;

function Options(props: AsMultiSelectProps) {
  const { value, options = NO_OPTIONS, disabled, readonly, placeholder, onBlur } = props;
  const { t } = useAsLocale();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const { anchor, input, press } = useChips();
  const locked = disabled || readonly;
  const held = heldOptions(options, value);
  const shown = matchingOptions(options, search);
  const { onInputFocus, onInputBlur, onListOpen, onEdited } = useAsControlUse(onBlur);

  function onOpenChange(next: boolean) {
    if (next && locked) return;
    setOpen(next);
    if (!next) setSearch("");
  }
  // Locked while its list is open: a list that cannot be used is closed.
  if (open && locked) onOpenChange(false);
  useLayoutEffect(() => onListOpen(open), [open, onListOpen]);

  function onChange(next: Item[]) {
    if (deepEqual(next, value)) return;
    props.onChange(next);
    onEdited();
  }
  const isHeld = (option: TFormEntryOptions) => held.includes(option);
  const without = (option: TFormEntryOptions) =>
    (value ?? []).filter((item) => String(item) !== optKey(option));

  const list = useAsPicker({
    items: shown,
    getKey: optKey,
    isSelected: isHeld,
    onPick: (option) =>
      onChange(isHeld(option) ? without(option) : [...(value ?? []), itemOf(option)]),
    open,
    onOpenChange,
    multiple: true,
  });
  const text = useAsTextInput(search, (typed) => {
    setSearch(typed);
    onOpenChange(true);
    list.markFirst();
  });

  const control = (
    <div
      ref={anchor}
      className="as-multi-select-anchor"
      onClick={() => {
        if (locked) return;
        input.current?.focus();
        onOpenChange(true);
      }}
    >
      {held.map((option, index) => (
        <Chip
          key={optKey(option)}
          label={optLabel(option)}
          disabled={locked}
          onRemove={() => press(() => onChange(without(option)), index)}
        />
      ))}
      <input
        {...controlProps(props)}
        {...list.inputProps}
        {...text.inputProps}
        ref={input}
        name={undefined}
        type="text"
        className="as-multi-select-input"
        placeholder={held.length ? "" : (placeholder ?? t("UI_SELECT_PLACEHOLDER"))}
        readOnly={readonly}
        onFocus={() => {
          onInputFocus();
          if (!isQuietFocus()) onOpenChange(true);
        }}
        onBlur={onInputBlur}
      />
      {held.length > 0 && !locked && (
        <button
          type="button"
          className="as-multi-select-clear"
          aria-label={t("UI_CLEAR_SELECTION")}
          onClick={(event) => {
            event.stopPropagation();
            press(() => onChange([]));
          }}
        >
          <span className="i-as-close" aria-hidden="true" />
        </button>
      )}
      <span className="as-multi-select-caret i-as-chevron-down" aria-hidden="true" />
    </div>
  );
  return (
    <div className="as-multi-select-root">
      <AsPickerPopup
        open={open}
        onClose={() => onOpenChange(false)}
        anchor={control}
        anchorRef={anchor}
        inputRef={input}
        container={props.popupContainer}
        className="as-multi-select-content"
      >
        <div {...list.listProps} className="as-multi-select-viewport">
          {shown.map((option, index) => (
            <div
              key={optKey(option)}
              {...list.getOptionProps(option, index)}
              className="as-multi-select-item"
            >
              <span className="as-multi-select-item-label">{optLabel(option)}</span>
            </div>
          ))}
          {shown.length === 0 && (
            <div className="as-multi-select-empty">{t("UI_FORM_NO_MATCHES")}</div>
          )}
        </div>
        {options.length > 2 && (
          <div className="as-multi-select-footer">
            <button
              type="button"
              className="as-multi-select-footer-action"
              disabled={held.length === options.length}
              onClick={() => press(() => onChange(options.map(itemOf)))}
            >
              {t("UI_SELECT_ALL")}
            </button>
            <button
              type="button"
              className="as-multi-select-footer-action"
              disabled={held.length === 0}
              onClick={() => press(() => onChange([]))}
            >
              {t("UI_CLEAR")}
            </button>
          </div>
        )}
      </AsPickerPopup>
      {/* The values, for a form the browser submits itself. */}
      {props.name &&
        value?.map((item) => (
          <input key={item} type="hidden" name={props.name} value={item} disabled={disabled} />
        ))}
    </div>
  );
}
