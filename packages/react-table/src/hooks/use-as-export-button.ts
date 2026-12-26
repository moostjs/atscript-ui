import type { ButtonHTMLAttributes, Ref } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useUnit } from "@atscript/react-form/reactivity";
import {
  createExportButton,
  type ExportButtonOptions,
  type ExportResult,
} from "@atscript/ui-core/table";
import { useCoreState } from "./context";
import { useView } from "./plain";
import type { AsTableHandle } from "./table-types";
import { useElement } from "./use-element";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export interface UseAsExportButtonOptions extends OrUndefined<ExportButtonOptions> {
  /** The file was handed to the browser. */
  onExported?: ((result: ExportResult) => void) | undefined;
  /** Why there is no file; not after a cancel. */
  onError?: ((error: Error) => void) | undefined;
}

export interface UseAsExportButtonReturn {
  running: boolean;
  /** How far it is: "3,000 of 12,345 rows"; empty before the first answer. */
  text: string;
  /** The same in percent; `undefined` while nobody knows. */
  part: number | undefined;
  /** Why the last export gave no file, for the user. */
  error: string;
  /** For a screen reader (`role="status"`): the start and the end, not each page. */
  message: string;
  buttonProps: ButtonProps & { ref: Ref<HTMLButtonElement> };
  /** For a button beside it, while `running`. */
  cancelProps: ButtonProps;
}

/** What `<AsExportButton>` does, for buttons of your own. */
export function useAsExportButton(
  options: UseAsExportButtonOptions = {},
  table?: AsTableHandle,
): UseAsExportButtonReturn {
  const { t } = useAsLocale();
  const state = useCoreState("useAsExportButton", table);
  const { ref, el } = useElement<HTMLButtonElement>();
  const unit = useUnit(
    (live: UseAsExportButtonOptions) =>
      createExportButton(state, {
        button: el,
        options: () => live as ExportButtonOptions,
        onExported: (result) => live.onExported?.(result),
        onError: (error) => live.onError?.(error),
      }),
    {
      format: options.format,
      content: options.content,
      totals: options.totals,
      filters: options.filters,
      filename: options.filename,
      columns: options.columns,
      formatters: options.formatters,
      formatCell: options.formatCell,
      csv: options.csv,
      maxRows: options.maxRows,
      maxGroups: options.maxGroups,
      pageSize: options.pageSize,
      concurrency: options.concurrency,
      onExported: options.onExported,
      onError: options.onError,
    },
    [state],
  );
  const { run, cancel, running, text, part, error, message } = useView(unit);
  return {
    running,
    text,
    part,
    error,
    message,
    buttonProps: {
      ref,
      type: "button",
      "aria-label": running ? t("UI_EXPORT_RUNNING") : undefined,
      "aria-disabled": running || undefined,
      "aria-busy": running || undefined,
      onClick: () => void run(),
    },
    cancelProps: { type: "button", "aria-label": t("UI_EXPORT_CANCEL"), onClick: cancel },
  };
}
