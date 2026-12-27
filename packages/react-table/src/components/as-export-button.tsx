import { useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import { loadAgain } from "@atscript/ui-core/table";
import { cx } from "../class-names";
import {
  useAsExportButton,
  useAsTableMaps,
  type UseAsExportButtonOptions,
  type UseAsExportDialogOptions,
} from "../hooks";
import { lazyPart } from "./internal/lazy-part";
import type { AsExportDialogProps } from "./types";

const loadDialog = loadAgain(
  () => import("./defaults/as-export-dialog"),
  (part) => typeof part.AsExportDialog === "function",
);
const ExportDialog = lazyPart<AsExportDialogProps>(async () => (await loadDialog()).AsExportDialog);

export interface AsExportButtonProps
  extends
    UseAsExportButtonOptions,
    UseAsExportDialogOptions,
    Omit<HTMLAttributes<HTMLElement>, "children" | "onError" | "content"> {
  /** No dialog: exports at once. */
  direct?: boolean | undefined;
  /** What the button shows. `text`: how far it is, `"3,000 of 12,345 rows"`. */
  children?:
    | ReactNode
    | ((state: { running: boolean; text: string; part: number | undefined }) => ReactNode);
}

/**
 * Exports all rows of the table around it: a button that opens a dialog with the settings, and shows
 * how far the export is. The props are the options of `exportRows`: the defaults of the dialog, or
 * with `direct` what is exported at once, with "Cancel" beside the button. Other attributes (`id`,
 * `className`, `data-…`) go to its outer element.
 */
export function AsExportButton({
  direct,
  choice,
  onChoiceChange,
  settings,
  format,
  content,
  totals,
  filters,
  filename,
  columns,
  values,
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
  const { exportDialog: OwnDialog } = useAsTableMaps().controls ?? {};
  const exporter = useAsExportButton({
    settings,
    format,
    content,
    totals,
    filters,
    filename,
    columns,
    values,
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
  const { open, running, text, part, error, message, off, buttonProps, cancelProps } = exporter;
  const hasDialog = !direct && OwnDialog !== null;
  // From the first opening on: its end can then be seen.
  const [wasOpen, setWasOpen] = useState(open);
  if (open && !wasOpen) setWasOpen(true);
  const dialogProps = { exporter, choice, onChoiceChange };
  const shown =
    typeof children === "function"
      ? children({ running, text, part })
      : (children ?? (running ? text || "…" : t("UI_EXPORT")));
  return (
    <span {...attributes} className={cx("as-export-button", className)}>
      <button
        {...buttonProps}
        {...(hasDialog && {
          "aria-haspopup": "dialog",
          "aria-disabled": (!running && !!off) || undefined,
          onClick: exporter.show,
        })}
        data-off={off && !running ? "" : undefined}
        className="as-export-button-btn"
      >
        {running && (
          <span
            className="as-export-button-fill"
            style={{ "--as-export-part": part } as CSSProperties}
            aria-hidden="true"
          />
        )}
        <span className="as-export-button-label">{shown}</span>
      </button>
      {running && !hasDialog && (
        <button {...cancelProps} className="as-export-button-cancel">
          {t("UI_CANCEL")}
        </button>
      )}
      {error && !open && (
        <span className="as-export-button-error" role="alert">
          {error}
        </span>
      )}
      <span className="as-sr-only" role="status">
        {open ? "" : message}
      </span>
      {hasDialog && wasOpen && OwnDialog && <OwnDialog {...dialogProps} />}
      {hasDialog && wasOpen && !OwnDialog && (
        <ExportDialog
          {...dialogProps}
          onFailed={(reason) => {
            // The next press asks for its code again.
            exporter.setOpen(false);
            setWasOpen(false);
            exporter.fail(reason);
          }}
        />
      )}
    </span>
  );
}
