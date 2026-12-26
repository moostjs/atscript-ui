import { Tabs } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ExportPreviewCell, ExportPreviewSheet } from "@atscript/ui-core/table";
import type { UseAsExportDialogReturn } from "../../hooks";

/** The first lines of the file, as Excel or a text editor shows them. */
export function ExportPreview({ dialog }: { dialog: UseAsExportDialogReturn }) {
  const { t } = useAsLocale();
  const { fileName, sheets, sheet, setSheet, csv } = dialog;
  return (
    <div className="as-export-dialog-file">
      <div className="as-export-dialog-file-head">
        <span className="as-export-dialog-file-name">{fileName}</span>
        <span className="as-export-dialog-note">{t("UI_EXPORT_PREVIEW")}</span>
      </div>
      {csv ? (
        <div
          className="as-export-dialog-scroll"
          tabIndex={0}
          role="region"
          aria-label={t("UI_EXPORT_PREVIEW")}
        >
          <pre className="as-export-dialog-csv">{csv.text}</pre>
          {csv.more && <p className="as-export-dialog-csv-more">{csv.more}</p>}
        </div>
      ) : (
        <Tabs.Root
          value={sheet}
          onValueChange={(next) => setSheet(next as ExportPreviewSheet["key"])}
        >
          {sheets.map((one) => (
            <Tabs.Content key={one.key} value={one.key} className="as-export-dialog-scroll">
              <Grid sheet={one} />
            </Tabs.Content>
          ))}
          <Tabs.List className="as-export-dialog-tabs" aria-label={t("UI_EXPORT_SHEETS")}>
            {sheets.map(({ key, label }) => (
              <Tabs.Trigger key={key} value={key} className="as-export-dialog-tab">
                {label}
              </Tabs.Trigger>
            ))}
          </Tabs.List>
        </Tabs.Root>
      )}
    </div>
  );
}

function Grid({ sheet: { letters, lines, more, totals } }: { sheet: ExportPreviewSheet }) {
  return (
    <table className="as-export-dialog-grid">
      <thead>
        <tr>
          <td className="as-export-dialog-edge" />
          {letters.map((letter) => (
            <th key={letter} scope="col" className="as-export-dialog-edge">
              {letter}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map((line, i) => (
          <tr key={i} data-head={i === 0 || undefined}>
            <th scope="row" className="as-export-dialog-edge">
              {i + 1}
            </th>
            <Cells line={line} />
          </tr>
        ))}
        {more && (
          <tr>
            <td className="as-export-dialog-edge" />
            <td className="as-export-dialog-cell-more" colSpan={letters.length}>
              {more}
            </td>
          </tr>
        )}
        {totals.map((line, i) => (
          <tr key={`total ${i}`} data-head>
            <td className="as-export-dialog-edge" />
            <Cells line={line} />
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const Cells = ({ line }: { line: readonly ExportPreviewCell[] }) =>
  line.map(({ text, isNumber }, i) => (
    <td
      key={i}
      className={
        isNumber ? "as-export-dialog-cell as-export-dialog-cell-number" : "as-export-dialog-cell"
      }
    >
      {text}
    </td>
  ));
