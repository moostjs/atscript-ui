import { useEffect, useRef, useState } from "react";
import { formatLocaleOf } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form/locale";
import {
  AsExportButton,
  AsFilterField,
  AsFilters,
  AsPresetPicker,
  AsTableActions,
  useTableContext,
  useTableNavBridge,
  useTableSearch,
  useTableState,
  type ConfigTab,
} from "@atscript/react-table";

interface TableToolbarProps {
  title: string;
  isMulti: boolean;
  /** Left out: the user cannot switch the checkboxes on. */
  onToggleSelect?: () => void;
  filtersOverflow?: { maxVisible: number };
  /** Shows the button to export. */
  exportFile?: string;
}

const TABS: [ConfigTab, string, string][] = [
  ["columns", "Columns", "i-as-columns"],
  ["filters", "Filters", "i-as-filter"],
  ["sorters", "Sorters", "i-as-sorters"],
];

export function TableToolbar({
  title,
  isMulti,
  onToggleSelect,
  filtersOverflow,
  exportFile,
}: TableToolbarProps) {
  const table = useTableContext();
  const searchable = useTableState((state) => state.tableDef?.searchable);
  return (
    <>
      <header className="as-page-header flex-wrap">
        <div className="as-page-header-titles">
          <div className="as-page-header-eyebrow">atscript-ui demo · Tables</div>
          <div className="as-page-header-title-row">
            <h1 className="as-page-header-title">{title}</h1>
            {onToggleSelect && (
              <button
                type="button"
                className="as-page-title-toggle"
                aria-pressed={isMulti}
                title={
                  isMulti
                    ? "Hide checkboxes — show row actions inline"
                    : "Show selection checkboxes"
                }
                onClick={onToggleSelect}
              >
                <span className="i-as-check-square" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
        <div className="as-page-header-actions flex-wrap max-w-full">
          <AsPresetPicker />
          <AsTableActions />
          {exportFile && (
            <AsExportButton
              format="xlsx"
              filename={exportFile}
              totals
              filters
              data-testid="table-export"
            />
          )}
          <button type="button" className="as-page-toolbar-btn" onClick={() => void table.query()}>
            <span className="i-as-refresh" aria-hidden="true" />
            <span>Refresh</span>
          </button>
          <div className="as-page-toolbar-island">
            {TABS.map(([tab, name, icon]) => (
              <button
                key={tab}
                type="button"
                className="as-page-toolbar-island-btn"
                title={name}
                onClick={() => table.showConfigDialog(tab)}
              >
                <span className={icon} aria-hidden="true" />
              </button>
            ))}
          </div>
        </div>
      </header>
      <div className="as-page-toolbar">
        <div className="as-page-search">{searchable && <Search isMulti={isMulti} />}</div>
        <div className="as-page-toolbar-right">
          <Counts />
        </div>
        {filtersOverflow ? (
          <OverflowShowcase {...filtersOverflow} />
        ) : (
          <div className="as-page-filters-row">
            <AsFilters />
          </div>
        )}
      </div>
    </>
  );
}

function Search({ isMulti }: { isMulti: boolean }) {
  const { inputProps } = useTableSearch();
  const { onKeyDown } = useTableNavBridge({ mode: isMulti ? "multi" : "none" });
  return (
    <>
      <span className="as-page-search-icon i-ph:magnifying-glass" aria-hidden="true" />
      <input
        {...inputProps}
        type="search"
        className="as-page-search-input"
        placeholder="Search across all columns…"
        onKeyDown={(event) => onKeyDown(event)}
      />
    </>
  );
}

function Counts() {
  const table = useTableContext();
  const selected = useTableState((state) => state.selectedCount);
  const loaded = useTableState((state) => state.loadedCount);
  const total = useTableState((state) => state.totalCount);
  const { locale } = useAsLocale();
  const numbers = new Intl.NumberFormat(formatLocaleOf(locale));
  return (
    <>
      {selected > 0 && (
        <span className="as-page-selection-summary">
          <span className="as-page-selection-count">{selected} selected</span>
          <button type="button" className="as-page-toolbar-btn" onClick={table.clearSelection}>
            <span className="i-ph:x" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </span>
      )}
      <span className="as-page-pill">
        <strong className="as-page-pill-strong">{numbers.format(loaded)}</strong>
        {" of "}
        <strong className="as-page-pill-strong">{numbers.format(total)}</strong>
      </span>
    </>
  );
}

const SWITCHES = [
  ["demo-keep-focus-open", "Keep focus on open"],
  ["demo-keep-focus-close", "Keep focus on close"],
  ["demo-custom-overflow", "Custom popover body"],
  ["demo-built-in-trigger", "Built-in button"],
  ["demo-close-on-dialog", "Close on filter dialog"],
] as const;

/** What `<AsFilters maxVisible>` lets the page do with its popover. */
function OverflowShowcase({ maxVisible }: { maxVisible: number }) {
  const [open, setOpen] = useState(false);
  const [counts, setCounts] = useState({ open: 0, close: 0 });
  const [on, setOn] = useState<Partial<Record<(typeof SWITCHES)[number][0], boolean>>>({});
  const editing = useTableState((state) => state.filterDialogColumn !== null);
  const closes = on["demo-close-on-dialog"];
  const wasEditing = useRef(editing);
  useEffect(() => {
    if (editing && !wasEditing.current && closes) setOpen(false);
    wasEditing.current = editing;
  }, [editing, closes]);
  return (
    <>
      <div className="as-page-filters-row">
        <AsFilters
          maxVisible={maxVisible}
          overflowOpen={open}
          onOverflowOpenChange={setOpen}
          onOverflowOpenAutoFocus={(event) => {
            setCounts((now) => ({ ...now, open: now.open + 1 }));
            if (on["demo-keep-focus-open"]) event.preventDefault();
          }}
          onOverflowCloseAutoFocus={(event) => {
            setCounts((now) => ({ ...now, close: now.close + 1 }));
            if (on["demo-keep-focus-close"]) event.preventDefault();
          }}
          renderOverflowTrigger={
            on["demo-built-in-trigger"]
              ? undefined
              : ({ activeCount, isOpen }) => (
                  <button
                    type="button"
                    className="as-page-toolbar-btn demo-more-filters"
                    data-open={isOpen ? "true" : "false"}
                  >
                    More ({activeCount})
                  </button>
                )
          }
          renderOverflow={
            on["demo-custom-overflow"]
              ? ({ columns, close }) => (
                  <div className="demo-overflow-body flex flex-col gap-$s">
                    <div className="demo-overflow-title text-callout">
                      {columns.length} more filters
                    </div>
                    {columns.map((column) => (
                      <AsFilterField key={column.path} column={column} />
                    ))}
                    <button
                      type="button"
                      className="as-page-toolbar-btn demo-overflow-done"
                      onClick={close}
                    >
                      Done
                    </button>
                  </div>
                )
              : undefined
          }
        />
      </div>
      <div className="demo-overflow-controls col-span-2 flex flex-wrap items-center gap-$m text-callout">
        <button
          type="button"
          className="as-page-toolbar-btn demo-overflow-open"
          onClick={() => setOpen(true)}
        >
          Open more filters
        </button>
        <button
          type="button"
          className="as-page-toolbar-btn demo-overflow-close"
          onClick={() => setOpen(false)}
        >
          Close more filters
        </button>
        <span className="demo-overflow-state">{open ? "open" : "closed"}</span>
        <span>
          open-auto-focus: <span className="demo-open-focus-count">{counts.open}</span>
        </span>
        <span>
          close-auto-focus: <span className="demo-close-focus-count">{counts.close}</span>
        </span>
        {SWITCHES.map(([name, label]) => (
          <label key={name} className="flex items-center gap-$xs">
            <input
              type="checkbox"
              className={name}
              checked={on[name] ?? false}
              onChange={(event) => setOn({ ...on, [name]: event.target.checked })}
            />
            {label}
          </label>
        ))}
      </div>
    </>
  );
}
