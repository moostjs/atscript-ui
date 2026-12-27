import { useRef, type ReactNode } from "react";
import { codeOf } from "@atscript/ui";
import { focusQuietly } from "@atscript/ui-core/form";
import {
  type AsRefPickerRow,
  useAsLocale,
  useAsPicker,
  useAsRefPicker,
  type UseAsRefPickerReturn,
  useAsTextInput,
} from "../../hooks";
import { AsInputControl } from "../internal/as-input-control";
import { AsPickerPopup, type AsPickerPopupProps } from "../as-picker-popup";
import { controlProps } from "../internal/control-props";
import type { AsComponentProps, AsRefRenderState } from "../types";
import { AsFieldShell } from "./as-field-shell";

export interface AsRefProps extends AsComponentProps {
  /** Next to the input, such as a button that opens another picker. */
  renderTrailing?: ((picker: AsRefRenderState) => ReactNode) | undefined;
  /** Below the rows of the list, such as "See all". */
  renderListEnd?: ((picker: AsRefRenderState) => ReactNode) | undefined;
  /** The element the list is put in. Default: in place, below the input. */
  popupContainer?: AsPickerPopupProps["container"];
}

/** A reference to a row of another table or dictionary, searched as the user types. */
export function AsRef(props: AsRefProps) {
  const picker = useAsRefPicker(props);
  return (
    <AsFieldShell {...props} hideOptionalClear={picker.status === "ready"}>
      {picker.status === "none" ? (
        <AsInputControl {...props} type="text" />
      ) : picker.status === "loading" ? (
        <div className="as-ref-loading" aria-busy="true">
          <span className="as-ref-spinner" aria-hidden="true" />
        </div>
      ) : (
        <RefControl {...props} picker={picker} />
      )}
    </AsFieldShell>
  );
}

const keyOf = (row: AsRefPickerRow) => row.key;

function RefControl({ picker, ...props }: AsRefProps & { picker: UseAsRefPickerReturn }) {
  const { name, value, disabled, readonly, label, renderTrailing, renderListEnd } = props;
  const { t } = useAsLocale();
  const input = useRef<HTMLInputElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const { isOpen, setOpen, rows, searching } = picker;
  const list = useAsPicker({
    items: searching ? [] : rows,
    getKey: keyOf,
    isSelected: (row) => row.key === picker.selectedKey,
    onPick: (row) => picker.selectItem(row.row),
    open: isOpen,
    onOpenChange: setOpen,
    pending: picker.pending,
    // The user picks from what comes.
    onEnter: picker.searchNow,
  });
  const text = useAsTextInput(picker.inputText, (typed) => {
    picker.type(typed);
    list.markFirst();
  });
  const slot: AsRefRenderState = {
    searchText: picker.searchText,
    selectItem: picker.selectItem,
    scope: picker.scope,
    clientFactory: picker.clientFactory,
    close: () => setOpen(false),
    focus: () => focusQuietly(input.current),
  };
  const control = (
    <div ref={anchor} className="as-ref-anchor">
      <input
        {...controlProps(props)}
        {...list.inputProps}
        {...text.inputProps}
        ref={input}
        name={undefined}
        type="text"
        className="as-ref-input"
        placeholder={props.placeholder}
        readOnly={readonly}
        onFocus={picker.onFocus}
        // The input keeps the focus after a pick or Escape.
        onClick={() => setOpen(true)}
        onBlur={picker.onBlur}
      />
      {picker.canClear && (
        <button
          type="button"
          className="as-ref-clear"
          // The keyboard empties the input itself.
          tabIndex={-1}
          aria-label={label ? t("UI_FORM_CLEAR_FIELD", { field: label }) : t("UI_CLEAR")}
          onClick={() => {
            picker.clear();
            list.markSelected();
            input.current?.focus();
          }}
        >
          <span className="i-as-close" aria-hidden="true" />
        </button>
      )}
    </div>
  );
  return (
    <div className="as-ref-root">
      <AsPickerPopup
        open={isOpen}
        onClose={() => setOpen(false)}
        anchor={control}
        anchorRef={anchor}
        inputRef={input}
        container={props.popupContainer}
        className="as-ref-content"
      >
        <div {...list.listProps} className="as-ref-viewport">
          {searching ? (
            <div className="as-ref-status">
              <span className="as-ref-spinner" aria-hidden="true" />
            </div>
          ) : rows.length === 0 ? (
            <div className="as-ref-status">
              {picker.isOffline
                ? t("UI_OFFLINE_NOT_AVAILABLE")
                : t(picker.failed ? "UI_FORM_SEARCH_FAILED" : "UI_FORM_NO_RESULTS")}
            </div>
          ) : (
            rows.map((row, index) => (
              <div key={row.key} {...list.getOptionProps(row, index)} className="as-ref-item">
                <span className="as-ref-item-id">{row.code}</span>
                <span className="as-ref-item-label">
                  {row.label}
                  {row.description && (
                    <span className="as-ref-item-description"> — {row.description}</span>
                  )}
                </span>
              </div>
            ))
          )}
        </div>
        {renderListEnd && <Slot {...slot} render={renderListEnd} />}
      </AsPickerPopup>
      {renderTrailing && <Slot {...slot} render={renderTrailing} />}
      {/* The value, for a form the browser submits itself. */}
      {name && <input type="hidden" name={name} value={codeOf(value) ?? ""} disabled={disabled} />}
    </div>
  );
}

/** A component of its own: what it calls may use the input, which is not there while rendering. */
function Slot({
  render,
  ...picker
}: AsRefRenderState & { render: (picker: AsRefRenderState) => ReactNode }) {
  return render(picker);
}
