import { AsFieldShell } from "@atscript/react-form";
import { useAsPasskey, type AsPasskeyProps } from "../hooks";

/** A button to sign in with a passkey, or to add one: the browser's answer goes out with the field's action. */
export function AsPasskey(props: AsPasskeyProps) {
  const { available, busy, locked, error, start } = useAsPasskey(props);
  if (!available && !error) return null;
  const messageId = `${props.inputId}-passkey`;
  const describedBy = [error && messageId, (props.error || props.hint) && props.errorId];
  return (
    // Without the action's own link: it would submit no passkey. The shell's error is the form's
    // for this field; ours stands next to it, never in its place.
    <AsFieldShell {...props} chromeless formAction={undefined} fieldClass="as-passkey">
      <div className="as-passkey-stack">
        {available && (
          // Not `disabled` while busy: it would lose the focus to the page.
          <button
            id={props.inputId}
            type="button"
            className="as-passkey-btn"
            disabled={locked}
            aria-disabled={busy || undefined}
            aria-busy={busy}
            aria-describedby={describedBy.filter(Boolean).join(" ") || undefined}
            onClick={() => void start()}
          >
            <span
              className={busy ? "as-passkey-icon i-as-loading" : "as-passkey-icon i-as-passkey"}
              aria-hidden="true"
            />
            <span>{props.formAction?.label ?? props.label}</span>
          </button>
        )}
        {error && (
          <div
            id={messageId}
            className={available ? "as-passkey-error" : "as-passkey-note"}
            role={available ? "alert" : undefined}
          >
            {error}
          </div>
        )}
      </div>
    </AsFieldShell>
  );
}
