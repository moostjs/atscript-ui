import { useAsLocale } from "@atscript/react-form/locale";
import { isOfflineError } from "@atscript/ui-core/table";
import type { MouseEvent, ReactNode } from "react";

/** The box around it: a missing connection is no error, and does not look like one. */
export const loadErrorClass = (error: Error): string =>
  isOfflineError(error) ? "as-table-offline" : "as-table-error";

/** Why there are no rows, or no values to choose from. `children`: a button that asks again. */
export function LoadError({ error, children }: { error: Error; children?: ReactNode }) {
  const { t } = useAsLocale();
  return (
    <div className="as-vh-empty">
      {isOfflineError(error) ? (
        <>
          <span className="as-vh-offline-icon i-as-offline" aria-hidden="true" />
          <p className="as-vh-empty-title">{error.message}</p>
        </>
      ) : (
        <>
          <span className="as-vh-error-icon i-as-warning" aria-hidden="true" />
          <p className="as-vh-empty-title">{t("UI_TABLE_LOAD_FAILED")}</p>
          <p className="as-vh-empty-body">{error.message}</p>
        </>
      )}
      {children}
    </div>
  );
}

interface FailedTextProps {
  error: Error;
  text: string;
  /** Without it nothing can be asked again. */
  onRetry: ((event: MouseEvent<HTMLButtonElement>) => void) | undefined;
}

/** What could not be loaded, in a line, and a button that asks again. */
export function FailedText(props: FailedTextProps) {
  const { t } = useAsLocale();
  const { message } = props.error;
  const isOffline = isOfflineError(props.error);
  return (
    <>
      <span
        className={
          isOffline
            ? "as-offline-note-icon i-as-offline"
            : "as-analytical-table-note-icon i-as-warning"
        }
        aria-hidden="true"
      />
      <span className="as-analytical-table-note-text" title={isOffline ? undefined : message}>
        {isOffline ? message : props.text}
      </span>
      {props.onRetry && (
        <button type="button" className="as-analytical-table-note-btn" onClick={props.onRetry}>
          {t("UI_GROUP_TRY_AGAIN")}
        </button>
      )}
    </>
  );
}
