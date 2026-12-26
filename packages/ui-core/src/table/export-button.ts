import { getNumberFormat } from "@atscript/ui";
import { computed, ref, shallowRef, type ComputedRef, type Ref, type Unit } from "../reactivity";
import {
  createTableExport,
  downloadExport,
  ExportError,
  type ExportResult,
  type ExportRowsOptions,
} from "./table-export";
import type { ReactiveTableState } from "./types";

/** What a button to export has besides its two events: all of `exportRows` that is no callback. */
export interface ExportButtonOptions extends Omit<
  ExportRowsOptions,
  "format" | "signal" | "onProgress"
> {
  format?: "csv" | "xlsx";
}

export interface ExportButtonHooks {
  /** The button that starts the export: it gets the focus back from the one that cancels. */
  button: Readonly<Ref<HTMLElement | null>>;
  /** Read at each start. */
  options: () => ExportButtonOptions;
  /** The file was handed to the browser. */
  onExported?: (result: ExportResult) => void;
  /** Why there is no file; not after a cancel. */
  onError?: (error: Error) => void;
}

/** A button that exports the table, with progress and cancel: all but its elements. */
export interface ExportButton extends Unit {
  /** Exports the table and saves the file. Does nothing while an export runs. */
  run: () => Promise<void>;
  cancel: () => void;
  running: ComputedRef<boolean>;
  /** "3,000 of 12,345 rows"; empty before the first answer. */
  text: ComputedRef<string>;
  /** How far it is, in percent; `undefined` while nobody knows. */
  part: ComputedRef<number | undefined>;
  /** Why the last one gave no file, for the user. */
  error: ComputedRef<string>;
  /** For a screen reader: the start and the end, not each page. */
  message: ComputedRef<string>;
}

const ERRORS = {
  tooManyRows: "UI_EXPORT_TOO_MANY_ROWS",
  writerNotLoaded: "UI_EXPORT_WRITER_NOT_LOADED",
  other: "UI_EXPORT_FAILED",
} as const;
const MESSAGES = {
  done: "UI_EXPORT_DONE",
  cancelled: "UI_EXPORT_CANCELLED",
} as const;

export function createExportButton(
  state: ReactiveTableState,
  { button, options, onExported, onError }: ExportButtonHooks,
): ExportButton {
  const { exportRows, progress } = createTableExport(state);
  const running = ref(false);
  const outcome = shallowRef<keyof typeof MESSAGES | keyof typeof ERRORS>();
  let abort: AbortController | undefined;

  const t = (id: string, params?: Record<string, unknown>) =>
    state.textOptions.value.t!(id, params);
  const count = (value: number) =>
    getNumberFormat(state.textOptions.value.locale, {}).format(value);

  function cancel(): void {
    abort?.abort();
  }

  async function run(): Promise<void> {
    if (running.value) return;
    running.value = true;
    outcome.value = undefined;
    abort = new AbortController();
    const { signal } = abort;
    let result: ExportResult | undefined;
    let failure: Error | undefined;
    try {
      result = await exportRows({ ...options(), signal });
      downloadExport(result);
      outcome.value = "done";
    } catch (error) {
      if (signal.aborted) outcome.value = "cancelled";
      else {
        failure = error instanceof Error ? error : new Error(String(error));
        outcome.value = failure instanceof ExportError ? failure.code : "other";
      }
    }
    // The button with the focus is about to go.
    const { activeElement } = document;
    if (activeElement && button.value?.parentElement?.contains(activeElement)) button.value.focus();
    running.value = false;
    if (failure) onError?.(failure);
    else if (result) onExported?.(result);
  }

  return {
    run,
    cancel,
    running: computed(() => running.value),
    text: computed(() => {
      const { done, total } = progress.value ?? { done: 0 };
      if (done === 0) return "";
      if (options().content === "groups") {
        return t("UI_EXPORT_PROGRESS_GROUPS", { count: count(done) });
      }
      return total === undefined
        ? t("UI_EXPORT_PROGRESS_OPEN", { count: count(done) })
        : t("UI_EXPORT_PROGRESS", { count: count(done), total: count(total) });
    }),
    part: computed(() => {
      const { done, total } = progress.value ?? { done: 0 };
      if (!total) return undefined;
      const wanted = Math.min(total, options().maxRows ?? total);
      return Math.min(100, Math.round((done / Math.max(1, wanted)) * 100));
    }),
    error: computed(() => {
      const { value } = outcome;
      return value && value in ERRORS
        ? t(ERRORS[value as keyof typeof ERRORS], { max: count(1_048_576) })
        : "";
    }),
    message: computed(() => {
      if (running.value) return t("UI_EXPORT_RUNNING");
      const { value } = outcome;
      return value && value in MESSAGES ? t(MESSAGES[value as keyof typeof MESSAGES]) : "";
    }),
    // Nobody waits for the file on a page that is gone.
    start: () => cancel,
  };
}
