import type { ReactNode } from "react";
import { clearKeepingFocus } from "@atscript/ui-core/form";
import { useAsFieldShell, useAsFocusFirstAfter, useAsLocale, useAsUnionVariant } from "../../hooks";
import { cx } from "../../class-names";
import { AsNoData } from "../internal/as-no-data";
import { AsVariantPicker } from "../internal/as-variant-picker";
import { AsOptionalClear, AsRemoveButton } from "../internal/header-buttons";
import { hiddenStyle } from "../internal/hidden-style";
import type { AsComponentProps } from "../types";

/** What `renderHeader` and `renderStatus` get. */
export interface AsFieldShellState {
  /** Whether to mark the field as changed. */
  isDirty: boolean;
  /** The id for the element that says so to a screen reader. */
  statusId: string;
  /** What stands below the input: the error, else the hint. */
  error: string | undefined;
  hint: string | undefined;
}

export interface AsFieldShellProps extends Omit<
  AsComponentProps<never>,
  "value" | "onChange" | "displayText"
> {
  /** The input. */
  children?: ReactNode;
  /** A class for the root element, next to `className`. */
  fieldClass?: string | undefined;
  /** Leaves out the label, the description, the unset button and "Not set": the input has its own. */
  chromeless?: boolean | undefined;
  /** Shows the input of a field that is not set, instead of "Not set". */
  hideEmptyPlaceholder?: boolean | undefined;
  /** Leaves out the unset button: the input has its own. */
  hideOptionalClear?: boolean | undefined;
  /** Leaves out the switch between the variants of a union, for a component that shows its own. */
  hideVariantPicker?: boolean | undefined;
  /** Instead of the label. */
  renderHeader?: ((state: AsFieldShellState) => ReactNode) | undefined;
  /** Instead of the error, the hint and the "modified" of a screen reader below the input. */
  renderStatus?: ((state: AsFieldShellState) => ReactNode) | undefined;
  /** Below the input. */
  afterInput?: ReactNode;
}

/**
 * What our inputs stand in: the label, the description, the buttons to unset or remove the field,
 * the error or the hint, and "Not set". A component of your own passes its props on:
 *
 * ```tsx
 * function Stars(props: AsComponentProps<number>) {
 *   return <AsFieldShell {...props}><StarInput id={props.inputId} … /></AsFieldShell>;
 * }
 * ```
 *
 * `data-…` and `aria-…` attributes go to its root element, also those of `@ui.form.attr`.
 */
export function AsFieldShell(props: AsFieldShellProps) {
  const { t } = useAsLocale();
  const union = useAsUnionVariant();
  const variant = !props.hideVariantPicker && union && union.variants.length > 1 && union;
  const { rootRef, runAndFocus } = useAsFocusFirstAfter<HTMLDivElement>();
  const shell = useAsFieldShell(props);
  const { labelParts, isDirty, hint, statusId, showPlaceholder } = shell;
  const { inputId, errorId, descId, error, description, formAction, onToggleOptional } = props;
  const { chromeless, renderHeader, renderStatus } = props;
  const state: AsFieldShellState = { isDirty, statusId, error, hint };
  const label = !chromeless && labelParts;
  // A variant with one fixed value (`'not_yet'`): nothing to type, so the picker is the control of
  // the field. It can always be unset: there is no input to empty.
  const isFixed =
    props.children == null &&
    !!variant &&
    variant.variants[variant.currentIndex]?.fixedValue !== undefined;
  const showClear =
    shell.showOptionalClear ||
    (isFixed && !!props.optional && shell.editable && !props.hideOptionalClear);
  const labelId = `${inputId}-label`;
  const pickerControl = isFixed
    ? {
        id: inputId,
        "aria-labelledby": label ? `${labelId} ${inputId}` : undefined,
        "aria-invalid": !!error || undefined,
        "aria-describedby": props.ariaDescribedBy,
      }
    : undefined;
  const labelText = label && (
    <>
      {label.base}
      {label.suffix && <span className="as-field-label-index">&nbsp;{label.suffix}</span>}
    </>
  );
  const unset = () => void clearKeepingFocus(() => onToggleOptional?.(false), rootRef.current);
  const enable = () => runAndFocus(() => onToggleOptional?.(true));
  const showFooter = error || isDirty || (!showPlaceholder && (hint || formAction || renderStatus));
  return (
    <div
      {...domAttributes(props)}
      ref={rootRef}
      className={cx("as-default-field", props.fieldClass, props.className)}
      style={hiddenStyle(props.hidden, props.style)}
      data-dirty={isDirty ? "" : undefined}
    >
      {(renderHeader || label || shell.showRemove || showClear || variant) && (
        <div className="as-field-header-row">
          <div className="as-field-header-content">
            {renderHeader
              ? renderHeader(state)
              : label &&
                (isFixed ? (
                  <span id={labelId} className="as-field-label">
                    {labelText}
                  </span>
                ) : (
                  <label htmlFor={inputId} className="as-field-label">
                    {labelText}
                  </label>
                ))}
            {variant && (
              <AsVariantPicker
                variant={variant}
                path={props.path}
                disabled={!shell.editable}
                control={pickerControl}
              />
            )}
          </div>
          {(showClear || shell.showRemove) && (
            <div className="as-field-header-actions">
              {showClear ? <AsOptionalClear onClear={unset} /> : <AsRemoveButton {...props} />}
            </div>
          )}
        </div>
      )}

      {description && !chromeless && (
        <div id={descId} className="as-field-description">
          {description}
        </div>
      )}

      {showPlaceholder ? (
        <AsNoData
          kind={props.type === "textarea" ? "textarea" : "input"}
          onEdit={shell.editable ? enable : undefined}
          aria-describedby={shell.placeholderDescribedBy}
        />
      ) : (
        <>
          {!isFixed && (
            <div className="as-field-input-row" {...shell.inputRowProps}>
              {props.children}
            </div>
          )}
          {props.afterInput}
        </>
      )}

      {showFooter && (
        <div className="as-field-footer-row">
          {renderStatus ? (
            renderStatus(state)
          ) : (
            <>
              {error || hint ? (
                <div id={errorId} className="as-error-slot" role={error ? "alert" : undefined}>
                  {error || hint}
                </div>
              ) : (
                <span className="as-error-slot" aria-hidden="true" />
              )}
              {/* Read with the input (`aria-describedby`); a live region would be read at every key. */}
              {isDirty && (
                <span id={statusId} className="as-field-status">
                  {t("UI_FORM_MODIFIED")}
                </span>
              )}
            </>
          )}
          {formAction && !showPlaceholder && (
            <button
              type="button"
              className="as-field-action-link"
              disabled={props.disabled}
              onClick={() => props.onAction(formAction.id)}
            >
              {formAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function domAttributes(props: object): object {
  return Object.fromEntries(Object.entries(props).filter(([name]) => /^(data|aria)-/.test(name)));
}
