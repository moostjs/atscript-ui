import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../class-names";
import { useAsExportButton, type UseAsExportButtonOptions } from "../hooks";

export interface AsExportButtonProps
  extends
    UseAsExportButtonOptions,
    Omit<HTMLAttributes<HTMLElement>, "children" | "onError" | "content"> {
  /** What the button shows. `text`: how far it is, `"3,000 of 12,345 rows"`. */
  children?:
    | ReactNode
    | ((state: { running: boolean; text: string; part: number | undefined }) => ReactNode);
}

/**
 * Exports all rows of the table around it and saves the file: a button with its progress, and
 * "Cancel" beside it while it runs. It asks nothing; for a dialog of your own use `useTableExport`.
 * The props are the options of `exportRows`, read at each start. Other attributes (`id`,
 * `className`, `data-…`) go to its outer element.
 */
export function AsExportButton({
  format,
  content,
  totals,
  filters,
  filename,
  columns,
  formatters,
  formatCell,
  csv,
  maxRows,
  maxGroups,
  pageSize,
  concurrency,
  onExported,
  onError,
  children,
  className,
  ...attributes
}: AsExportButtonProps) {
  const { t } = useAsLocale();
  const { running, text, part, error, message, buttonProps, cancelProps } = useAsExportButton({
    format,
    content,
    totals,
    filters,
    filename,
    columns,
    formatters,
    formatCell,
    csv,
    maxRows,
    maxGroups,
    pageSize,
    concurrency,
    onExported,
    onError,
  });
  const shown =
    typeof children === "function"
      ? children({ running, text, part })
      : (children ?? (running ? text || "…" : t("UI_EXPORT")));
  return (
    <span {...attributes} className={cx("as-export-button", className)}>
      <button {...buttonProps} className="as-export-button-btn">
        {running && (
          <span
            className="as-export-button-fill"
            style={{ "--as-export-part": part } as CSSProperties}
            aria-hidden="true"
          />
        )}
        <span className="as-export-button-label">{shown}</span>
      </button>
      {running && (
        <button {...cancelProps} className="as-export-button-cancel">
          {t("UI_CANCEL")}
        </button>
      )}
      {error && (
        <span className="as-export-button-error" role="alert">
          {error}
        </span>
      )}
      <span className="as-sr-only" role="status">
        {message}
      </span>
    </span>
  );
}
