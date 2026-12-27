import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ExportOption, ExportWay } from "@atscript/ui-core/table";
import { useAsExportDialog, type UseAsExportDialogReturn } from "../../hooks";
import type { AsExportDialogProps } from "../types";
import { ExportPreview } from "./export-preview";

/** What is in `<AsExportDialog>` below its title. There while it is open. */
export function ExportSettings({ exporter, choice, onChoiceChange }: AsExportDialogProps) {
  const { t } = useAsLocale();
  const dialog = useAsExportDialog(exporter, { choice, onChoiceChange });
  const { running, message, cancel, setOpen } = exporter;
  const main = useRef<HTMLButtonElement>(null);
  const wasRunning = useRef(running);
  // After a cancel or an error the settings are back.
  useEffect(() => {
    if (wasRunning.current && !running) main.current?.focus();
    wasRunning.current = running;
  }, [running]);
  return (
    <>
      {running ? (
        <Progress exporter={exporter} fileName={dialog.fileName} />
      ) : (
        <Settings dialog={dialog} error={exporter.error} />
      )}
      <span className="as-sr-only" role="status">
        {message}
      </span>
      <div className="as-export-dialog-footer">
        <button
          type="button"
          className="as-filter-btn"
          onClick={running ? cancel : () => setOpen(false)}
        >
          {running ? t("UI_EXPORT_CANCEL") : t("UI_CANCEL")}
        </button>
        <button
          ref={main}
          type="button"
          className="as-filter-btn-apply"
          disabled={!running && !dialog.canExport}
          onClick={running ? () => setOpen(false) : dialog.run}
        >
          {running ? t("UI_EXPORT_HIDE") : t("UI_EXPORT")}
        </button>
      </div>
    </>
  );
}

function Progress({
  exporter: { text, part },
  fileName,
}: Pick<AsExportDialogProps, "exporter"> & { fileName: string }) {
  const { t } = useAsLocale();
  return (
    <div className="as-export-dialog-body">
      <p className="as-export-dialog-file-name">{fileName}</p>
      <div
        className="as-export-dialog-bar"
        role="progressbar"
        aria-label={t("UI_EXPORT")}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={part}
        aria-valuetext={text || undefined}
      >
        <span
          className="as-export-dialog-bar-fill"
          style={{ "--as-export-part": part } as CSSProperties}
        />
      </div>
      <p className="as-export-dialog-note">{text || "…"}</p>
      <p className="as-export-dialog-note">{t("UI_EXPORT_HIDE_HINT")}</p>
    </div>
  );
}

function Settings({ dialog, error }: { dialog: UseAsExportDialogReturn; error: string }) {
  const { t } = useAsLocale();
  const id = useId();
  const [showsColumns, setShowsColumns] = useState(false);
  const { warning, hint, format, contents, totalsNote, ways, names, columns, set, setColumn } =
    dialog;
  const isCsv = format === "csv";
  /** Enter on a choice exports; on a button it presses the button. */
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
    event.preventDefault();
    dialog.run();
  };
  return (
    <div className="as-export-dialog-body" onKeyDown={onKeyDown}>
      <p className="as-export-dialog-what">
        <b className="as-export-dialog-count">{dialog.count}</b>
        {dialog.scope.map((one) => (
          <span key={one} className="as-export-dialog-scope">
            {one}
          </span>
        ))}
      </p>
      {warning || error ? (
        <p className="as-export-dialog-warning" role="alert">
          <span className="as-export-dialog-icon i-as-warning" aria-hidden="true" />
          <span>{warning || error}</span>
        </p>
      ) : (
        hint && (
          <p className="as-export-dialog-hint">
            <span className="as-export-dialog-icon i-as-clock" aria-hidden="true" />
            <span>{hint}</span>
          </p>
        )
      )}
      {dialog.isFromLastTime && (
        <p>
          {t("UI_EXPORT_LAST_TIME")}{" "}
          <button type="button" className="as-export-dialog-link" onClick={dialog.reset}>
            {t("UI_EXPORT_USUAL")}
          </button>
        </p>
      )}
      <div className="as-export-dialog-settings">
        <Choice
          label={t("UI_EXPORT_FILE")}
          options={dialog.formats}
          value={format}
          onPick={(next) => set({ format: next })}
        />
        {contents.length > 0 && (
          <Choice
            label={t("UI_EXPORT_CONTENT")}
            options={contents}
            value={dialog.content}
            disabled={!!totalsNote}
            onPick={(next) => set({ content: next })}
          />
        )}
        {ways.length > 0 && (
          <Choice
            label={t("UI_EXPORT_NAMES")}
            options={ways}
            value={names}
            note={names ? undefined : t("UI_EXPORT_DIFFERS")}
            onPick={(next) => set({ names: next })}
          />
        )}
        <div className="as-export-dialog-row" role="group" aria-labelledby={`${id}-also`}>
          <span id={`${id}-also`} className="as-export-dialog-label">
            {t("UI_EXPORT_ALSO")}
          </span>
          <div className="as-export-dialog-ticks">
            {dialog.hasTotals && (
              <Tick
                checked={dialog.totals && !totalsNote}
                disabled={!!totalsNote}
                onChange={(isOn) => set({ totals: isOn })}
              >
                {t("UI_EXPORT_TOTALS")}
              </Tick>
            )}
            <Tick
              checked={dialog.filters && !isCsv}
              disabled={isCsv}
              onChange={(isOn) => set({ filters: isOn })}
            >
              {t("UI_EXPORT_FILTERS")}
            </Tick>
            {totalsNote && <span className="as-export-dialog-note">{totalsNote}</span>}
          </div>
        </div>
        {columns.length > 0 && (
          <div className="as-export-dialog-row">
            <span id={`${id}-columns`} className="as-export-dialog-label">
              {t("UI_TABLE_COLUMNS")}
            </span>
            <button
              id={`${id}-more`}
              type="button"
              className="as-export-dialog-more"
              aria-expanded={showsColumns}
              aria-controls={`${id}-list`}
              aria-labelledby={`${id}-columns ${id}-more`}
              onClick={() => setShowsColumns(!showsColumns)}
            >
              {dialog.columnsText}
              <span
                className={showsColumns ? "i-as-chevron-up" : "i-as-chevron-down"}
                aria-hidden="true"
              />
            </button>
          </div>
        )}
        {showsColumns && columns.length > 0 && (
          <ul
            id={`${id}-list`}
            className="as-export-dialog-columns"
            aria-labelledby={`${id}-columns`}
          >
            {columns.map((one) => (
              <li key={one.path} className="as-export-dialog-column">
                <Tick checked={one.isOn} onChange={(isOn) => setColumn(one.path, { isOn })}>
                  {one.label}
                </Tick>
                {one.ways.length > 0 && (
                  <span className="as-export-dialog-select-wrap">
                    <select
                      className="as-export-dialog-select"
                      value={one.way}
                      disabled={!one.isOn}
                      aria-label={t("UI_EXPORT_COLUMN_AS", { label: one.label })}
                      onChange={(event) =>
                        setColumn(one.path, { way: event.currentTarget.value as ExportWay })
                      }
                    >
                      {one.ways.map(({ value, text }) => (
                        <option key={value} value={value}>
                          {text}
                        </option>
                      ))}
                    </select>
                    <span
                      className="as-export-dialog-select-caret i-as-chevron-down"
                      aria-hidden="true"
                    />
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <ExportPreview dialog={dialog} />
    </div>
  );
}

interface ChoiceProps<V extends string> {
  label: string;
  options: readonly ExportOption<V>[];
  /** `undefined`: none of them. */
  value: V | undefined;
  disabled?: boolean;
  /** Stands behind them. */
  note?: string | undefined;
  onPick: (value: V) => void;
}

/** One of a few, of which one can be seen to be chosen: radio buttons in a row. */
function Choice<V extends string>(props: ChoiceProps<V>) {
  const { label, options, value, disabled, note, onPick } = props;
  const id = useId();
  return (
    <div className="as-export-dialog-row" role="radiogroup" aria-labelledby={id}>
      <span id={id} className="as-export-dialog-label">
        {label}
      </span>
      <div className="as-export-dialog-segment">
        {options.map((one) => (
          <label key={one.value} className="as-export-dialog-option">
            <input
              type="radio"
              className="as-export-dialog-radio"
              name={id}
              value={one.value}
              checked={one.value === value}
              disabled={disabled}
              onChange={() => onPick(one.value)}
            />
            <span>{one.text}</span>
          </label>
        ))}
      </div>
      {note && <span className="as-export-dialog-note">{note}</span>}
    </div>
  );
}

interface TickProps {
  checked: boolean;
  disabled?: boolean;
  onChange: (isOn: boolean) => void;
  children: ReactNode;
}

function Tick({ checked, disabled, onChange, children }: TickProps) {
  return (
    <label className="as-export-dialog-tick">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
      <span>{children}</span>
    </label>
  );
}
