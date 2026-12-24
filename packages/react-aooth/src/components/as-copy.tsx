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
}

/** A text to copy, such as a link or a key: read-only, with a button. */
export function AsCopy(props: AsCopyProps) {
  const { t } = useAsLocale();
  const text = props.value ?? "";
  const { copied, error, copy } = useAsCopy(text);
  const label = copied
    ? (props.copiedLabel ?? t("UI_AOOTH_COPIED"))
    : (props.copyLabel ?? t("UI_AOOTH_COPY"));
  return (
    <AsFieldShell {...props} fieldClass="as-copy" error={error}>
      <div className="as-copy-row">
        <input
          id={props.inputId}
          type="text"
          readOnly
          value={text}
          name={props.name}
          className="as-copy-input"
          aria-describedby={props.ariaDescribedBy}
          onFocus={selectOnFocus}
        />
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
