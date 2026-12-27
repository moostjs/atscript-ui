import { useCallback, type ButtonHTMLAttributes, type RefCallback } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useUnit } from "@atscript/react-form/reactivity";
import {
  createExportButton,
  type ExportButton,
  type ExportButtonOptions,
  type ExportResult,
} from "@atscript/ui-core/table";
import { useCoreState } from "./context";
import { useView, type Plain } from "./plain";
import type { AsTableHandle } from "./table-types";
import { useElement } from "./use-element";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement>;

export interface UseAsExportButtonOptions extends OrUndefined<ExportButtonOptions> {
  /** The file was handed to the browser. */
  onExported?: ((result: ExportResult) => void) | undefined;
  /** Why there is no file; not after a cancel. */
  onError?: ((error: Error) => void) | undefined;
}

/**
 * `text`: how far it is, "3,000 of 12,345 rows"; `part`: the same in percent. `error`: why the last
 * export gave no file, or what is not in it, for the user; `message`: its start and end, for `role="status"`. `open`,
 * `show` and `setOpen` are for a dialog with settings.
 */
export interface UseAsExportButtonReturn extends Omit<Plain<ExportButton>, "open"> {
  open: boolean;
  setOpen: (open: boolean) => void;
  /** For a button that exports at once. */
  buttonProps: ButtonProps & { ref: RefCallback<HTMLButtonElement> };
  /** For a button beside it, while `running`. */
  cancelProps: ButtonProps;
}

/**
 * What `<AsExportButton>` does, for buttons of your own: the export with its progress and cancel. It
 * goes on when the component goes away.
 */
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
    options,
    [state],
  );
  const { set, ...view } = useView(unit);
  const { running, run, cancel, off } = view;
  return {
    ...view,
    setOpen: useCallback((open: boolean) => set({ open }), [set]),
    buttonProps: {
      ref,
      type: "button",
      "aria-label": running ? t("UI_EXPORT_RUNNING") : undefined,
      "aria-disabled": running || !!off || undefined,
      title: (!running && off) || undefined,
      "aria-busy": running || undefined,
      onClick: () => void run(),
    },
    cancelProps: { type: "button", "aria-label": t("UI_EXPORT_CANCEL"), onClick: cancel },
  };
}
