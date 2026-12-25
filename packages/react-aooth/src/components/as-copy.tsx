import {
  AsFieldShell,
  selectOnFocus,
  useAsLocale,
  type AsComponentProps,
} from "@atscript/react-form";
import { useAsCopy } from "../hooks";

export interface AsCopyProps extends AsComponentProps<string> {
  /** Default: "Copied", in the app's language. */
  copiedLabel?: string | undefined;
  /** Default: "Copy", in the app's language. */
  copyLabel?: string | undefined;
  /** Shows the text line by line, in place of the one-line input. Default: `false`. */
  multiline?: boolean | undefined;
}

/** A text to copy, such as a link, a key or a list of codes: read-only, with a button. */
export function AsCopy(props: AsCopyProps) {
  const { t } = useAsLocale();
  const { multiline, inputId, ariaDescribedBy } = props;
  const text = props.value ?? "";
  const { copied, error, copy } = useAsCopy(text);
  const label = copied
    ? (props.copiedLabel ?? t("UI_AOOTH_COPIED"))
    : (props.copyLabel ?? t("UI_AOOTH_COPY"));
  const labelId = multiline && props.label ? `${inputId}-label` : undefined;
  return (
    <AsFieldShell
      {...props}
      fieldClass="as-copy"
      error={error}
      renderHeader={
        labelId
          ? () => (
              <span id={labelId} className="as-field-label">
                {props.label}
              </span>
            )
          : undefined
      }
    >
      <div className={multiline ? "as-copy-block" : "as-copy-row"}>
        {multiline ? (
          <pre
            id={inputId}
            className="as-copy-lines"
            role="group"
            aria-labelledby={labelId}
            aria-describedby={ariaDescribedBy}
          >
            {text}
          </pre>
        ) : (
          <input
            id={inputId}
            type="text"
            readOnly
            value={text}
            name={props.name}
            className="as-copy-input"
            aria-describedby={ariaDescribedBy}
            onFocus={selectOnFocus}
          />
        )}
        <button
          type="button"
          className={copied ? "as-copy-btn copied" : "as-copy-btn"}
          disabled={!text}
          aria-label={label}
          onClick={() => void copy()}
        >
          <span
            className={copied ? "as-copy-icon i-as-check-circle" : "as-copy-icon i-as-copy"}
            aria-hidden="true"
          />
          <span className="as-copy-label" aria-live="polite">
            {label}
          </span>
        </button>
      </div>
    </AsFieldShell>
  );
}
