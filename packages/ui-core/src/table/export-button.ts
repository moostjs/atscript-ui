import { computed, ref, shallowRef, type ComputedRef, type Ref, type Unit } from "../reactivity";
import {
  createTableExport,
  downloadExport,
  ExportError,
  MAX_SHEET_ROWS,
  type ExportResult,
  type ExportRowsOptions,
  type ExportSettings,
} from "./table-export";
import { isByLoss, isOffline } from "../network";
import { serverWaitOf } from "./server-wait";
import type { ReactiveTableState } from "./types";

/** What a button to export has besides its two events. */
export interface ExportButtonOptions
  extends ExportSettings, Omit<ExportRowsOptions, "format" | "signal" | "onProgress"> {
  /** The same options as one object, such as a user's choice. One given by itself wins. */
  settings?: ExportSettings;
}
/** {@link ExportButtonOptions} with the `settings` in their places. */
export type ExportButtonRun = Omit<ExportButtonOptions, "settings">;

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

/**
 * A button that exports the table, with progress and cancel: all but its elements. An export goes on
 * when the button, the table or the page around it goes away: the user waits for the file.
 */
export interface ExportButton extends Unit {
  /**
   * Exports the table and saves the file. Does nothing while an export runs. `options`: in place of
   * those of the app, each by itself.
   */
  run: (options?: ExportButtonRun) => Promise<void>;
  cancel: () => void;
  /** Whether its dialog is open; a file that is saved closes it, unless {@link error} has a word on it. */
  open: Ref<boolean>;
  /** Opens the dialog. */
  show: () => void;
  /** What the app has given. */
  options: ComputedRef<ExportButtonRun>;
  running: ComputedRef<boolean>;
  /**
   * "3,000 of 12,345 rows"; empty before the first answer. While it waits for more than two seconds
   * because the server is asked too often, it says that.
   */
  text: ComputedRef<string>;
  /** How far it is, in percent; `undefined` while nobody knows. */
  part: ComputedRef<number | undefined>;
  /** Why the last one gave no file, or what is not in it; for the user. */
  error: ComputedRef<string>;
  /** Why nothing can be exported now: there is no connection. Empty: it can. */
  off: ComputedRef<string>;
  /** For a screen reader: the start, the end and a long wait, not each page. */
  message: ComputedRef<string>;
  /** Says that the export did not work, such as when its dialog could not be loaded. */
  fail: (error: Error) => void;
}

const ERRORS = {
  tooManyRows: "UI_EXPORT_TOO_MANY_ROWS",
  writerNotLoaded: "UI_EXPORT_WRITER_NOT_LOADED",
  noTotals: "UI_GROUP_NO_SEARCH",
  offline: "UI_EXPORT_OFFLINE",
  other: "UI_EXPORT_FAILED",
  /** There is a file, with codes in place of names. */
  noNames: "UI_EXPORT_NO_NAMES",
} as const;
const MESSAGES = {
  done: "UI_EXPORT_DONE",
  cancelled: "UI_EXPORT_CANCELLED",
} as const;

export function createExportButton(
  state: ReactiveTableState,
  { button, options: given, onExported, onError }: ExportButtonHooks,
): ExportButton {
  const { exportRows, progress } = createTableExport(state);
  const { isBusy } = serverWaitOf(state);
  const options = computed(() => withSettings(given()));
  const running = ref(false);
  const open = ref(false);
  /** Of the export that runs. */
  const current = shallowRef<ExportButtonRun>({});
  const missing = shallowRef<readonly string[]>([]);
  const outcome = shallowRef<keyof typeof MESSAGES | keyof typeof ERRORS>();
  let abort: AbortController | undefined;
  // Rows that the app reads itself may be there without a connection.
  const off = computed(() =>
    isOffline() && state.grouped.hasServer ? t("UI_OFFLINE_ACTION") : "",
  );

  const t = (id: string, params?: Record<string, unknown>) =>
    state.textOptions.value.t!(id, params);

  const labelOf = (path: string) =>
    state.allColumns.value.find((column) => column.path === path)?.label ?? path;

  function cancel(): void {
    abort?.abort();
  }

  function fail(error: Error): void {
    if (error instanceof ExportError) outcome.value = error.code;
    else outcome.value = isByLoss(error) ? "offline" : "other";
    onError?.(error);
  }

  async function run(own?: ExportButtonRun): Promise<void> {
    if (running.value || off.value) return;
    current.value = { ...options.value, ...own };
    running.value = true;
    outcome.value = undefined;
    abort = new AbortController();
    const { signal } = abort;
    let result: ExportResult | undefined;
    let failure: Error | undefined;
    try {
      result = await exportRows({ ...current.value, signal });
      downloadExport(result);
      missing.value = result.missingTexts;
      outcome.value = missing.value.length > 0 ? "noNames" : "done";
      if (outcome.value === "done") open.value = false;
    } catch (error) {
      if (signal.aborted) outcome.value = "cancelled";
      else failure = error instanceof Error ? error : new Error(String(error));
    }
    // The button with the focus is about to go.
    const { activeElement } = document;
    if (activeElement && button.value?.parentElement?.contains(activeElement)) button.value.focus();
    running.value = false;
    if (failure) fail(failure);
    else if (result) onExported?.(result);
  }

  return {
    run,
    cancel,
    open,
    off,
    show() {
      if (!running.value && off.value) return;
      if (!running.value) outcome.value = undefined;
      // It gets the focus back from the dialog: a press in Safari does not give it.
      button.value?.focus({ preventScroll: true });
      open.value = true;
    },
    options,
    fail,
    running: computed(() => running.value),
    text: computed(() => {
      if (running.value && isBusy.value) return t("UI_SERVER_BUSY");
      const { done, total } = progress.value ?? { done: 0 };
      if (done === 0) return "";
      if (current.value.content === "groups") {
        const id = done === 1 ? "UI_EXPORT_PROGRESS_GROUPS_ONE" : "UI_EXPORT_PROGRESS_GROUPS";
        return t(id, { count: done });
      }
      if (total === undefined) {
        const id = done === 1 ? "UI_EXPORT_PROGRESS_OPEN_ONE" : "UI_EXPORT_PROGRESS_OPEN";
        return t(id, { count: done });
      }
      const id = total === 1 ? "UI_EXPORT_PROGRESS_ONE" : "UI_EXPORT_PROGRESS";
      return t(id, { count: done, total });
    }),
    part: computed(() => {
      const { done, total } = progress.value ?? { done: 0 };
      if (!total) return undefined;
      const wanted = Math.min(total, current.value.maxRows ?? total);
      return Math.min(100, Math.round((done / Math.max(1, wanted)) * 100));
    }),
    error: computed(() => {
      const { value } = outcome;
      return value && value in ERRORS
        ? t(ERRORS[value as keyof typeof ERRORS], {
            max: MAX_SHEET_ROWS,
            columns: missing.value.map(labelOf),
          })
        : "";
    }),
    message: computed(() => {
      if (running.value) return t(isBusy.value ? "UI_SERVER_BUSY" : "UI_EXPORT_RUNNING");
      const { value } = outcome;
      return value && value in MESSAGES ? t(MESSAGES[value as keyof typeof MESSAGES]) : "";
    }),
    start: () => () => {},
  };
}

/** An option that is `undefined` is not given: a component has all of them as props. */
function withSettings({ settings, ...own }: ExportButtonOptions): ExportButtonRun {
  const given = Object.entries(own).filter(([, value]) => value !== undefined);
  return { ...settings, ...Object.fromEntries(given) };
}
