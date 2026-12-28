import { useEffect, useRef, useState, type RefObject } from "react";
import { useLocation, useNavigate, useSearchParams } from "react-router";
import {
  AsTable,
  AsTableRoot,
  AsWindowTable,
  browserPresets,
  useTable,
  useTableState,
  useTableUrlQuery,
  type AsSelectCellState,
  type AsSelectHeaderState,
  type AsTableHandle,
  type AsTableProps,
} from "@atscript/react-table";
import { getDemoTable, type DemoTable } from "@atscript/vue-demo/src/client/domain/tables";
import { onAction } from "./actions";
import { components, types } from "./cell-types";
import { InfiniteScroll } from "./infinite-scroll";
import { areViewsMoved } from "@atscript/vue-demo/src/client/domain/views-place";
import { ViewsPlace } from "./views-place";
import { TablePagination } from "./table-pagination";
import { TableToolbar } from "./table-toolbar";
import { useMe } from "../api/me";

type SelectOn = "row" | "control";

interface TablePageProps {
  path: string;
  label: string;
}

const DEFAULT_COLUMN_MENU = { sort: true, filters: true, hide: true, resetWidth: true };
const NO_TABLE: Partial<DemoTable> = {};

/** The page of a table. With `key={path}`, so that another table starts anew. */
export function TablePage(props: TablePageProps) {
  // Its rights decide what the table asks for, and they come with the user.
  const loaded = useMe() !== undefined;
  return (
    <div className="flex flex-col flex-1 min-h-0 min-w-0">
      {loaded ? (
        <Loaded {...props} />
      ) : (
        <div className="flex-1 grid place-items-center text-current/60" aria-busy="true">
          Loading…
        </div>
      )}
    </div>
  );
}

function Loaded({ path, label }: TablePageProps) {
  const demo = getDemoTable(path) ?? NO_TABLE;
  const { apiPath = path, hostScope, selection, rowKey = "id" } = demo;
  const me = useMe();
  const canWrite = !!me?.permissions[path]?.write;
  const [isMoved, setIsMoved] = useState(areViewsMoved);
  const [selects, setSelects] = useState(false);
  const [holds, setHolds] = useState(false);
  const isMulti = selection ? true : canWrite && selects;

  // The table's state is in the address: a link, a reload and Back restore it.
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const urlQuery = useTableUrlQuery(
    { search, replace: (next) => void navigate({ search: next, hash }, { replace: true }) },
    // `?status=` of the page itself, which is a column too.
    { preserveKeys: (key) => key === hostScope?.key },
  );
  const [params, setParams] = useSearchParams();
  const scope = (hostScope && params.get(hostScope.key)) || undefined;
  function setScope(value: string | undefined) {
    if (!hostScope) return;
    const next = new URLSearchParams(params);
    if (value) next.set(hostScope.key, value);
    else next.delete(hostScope.key);
    setParams(next, { replace: true });
  }

  const table = useTable({
    ...urlQuery,
    url: `/api/db/tables/${apiPath}`,
    urlQuerySync: demo.urlQuerySync,
    limit: demo.limit,
    blockSize: demo.blockSize,
    rowValueFn: (row) => row[rowKey],
    selectionPersistence: selection?.persistence,
    selectAllMatching: demo.selectAllMatching,
    forceFilters: (hostScope ? scope && { [hostScope.key]: scope } : demo.forceFilters) as never,
    blockQuery: holds,
    preset: {
      tableKey: demo.tableKey ?? path,
      systemPresets: demo.systemPresets,
      ...(demo.presetsInBrowser && !isMoved
        ? { store: browserPresets({ user: me?.username }) }
        : { url: "/api/db/_presets" }),
    },
    onAction: (action, ids, result) => onAction(path, apiPath, action, ids, result),
  });

  return (
    <AsTableRoot table={table} types={types} components={components}>
      <TableToolbar
        title={label}
        isMulti={isMulti}
        onToggleSelect={canWrite && !selection ? () => setSelects(!selects) : undefined}
        filtersOverflow={demo.filtersOverflow}
        exportFile={demo.exportFile}
      />
      {demo.presetsInBrowser && me && (
        <ViewsPlace user={me.username} isMoved={isMoved} onChange={setIsMoved} />
      )}
      {hostScope && (
        <div
          className="demo-host-scope flex items-center gap-$m mx-$l mb-$s text-callout"
          data-testid="host-scope"
        >
          <span className="text-current/60">{hostScope.key}</span>
          <div className="flex items-center gap-$xs" role="group" aria-label="Status scope">
            {[undefined, ...hostScope.options].map((option) => (
              <button
                key={option ?? "all"}
                type="button"
                className={`demo-scope-btn px-$s h-fingertip-s rounded-base border-1 cursor-pointer ${scope === option ? "scope-primary c8-filled" : "layer-0"}`}
                aria-pressed={scope === option}
                onClick={() => setScope(option)}
              >
                {option ?? "All"}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-$xs">
            <input
              type="checkbox"
              className="demo-hold-queries"
              checked={holds}
              onChange={(event) => setHolds(event.target.checked)}
            />
            Hold queries
          </label>
        </div>
      )}
      <Rows
        table={table}
        demo={demo}
        options={{
          select: isMulti ? "multi" : "none",
          rowSelectable: selection?.rowSelectable,
          // Not where a table's one row action would share a menu with it.
          rowDelete: canWrite && !demo.noRowDelete,
          cellStatus: demo.cellStatus,
          rowStatus: demo.rowStatus,
          quickView: demo.quickView,
          columnMenu: demo.columnMenu ?? DEFAULT_COLUMN_MENU,
        }}
      />
    </AsTableRoot>
  );
}

interface RowsProps {
  table: AsTableHandle;
  demo: Partial<DemoTable>;
  options: Pick<
    AsTableProps,
    | "select"
    | "rowSelectable"
    | "rowDelete"
    | "columnMenu"
    | "cellStatus"
    | "rowStatus"
    | "quickView"
  >;
}

function Rows({ table, demo, options }: RowsProps) {
  const { kind = "virtual", mode = "pagination", selection, actionsColumn = "last" } = demo;
  const [selectOn, setSelectOn] = useState<SelectOn>(selection?.on ?? "row");
  const [ownControls, setOwnControls] = useState(false);
  const isLoading = useTableState((state) => state.loadingMetadata, table);
  const box = useRef<HTMLDivElement>(null);
  useMainTableMark(box);
  return (
    <>
      {selection && (
        <div className="demo-selection-controls flex items-center gap-$m mx-$l mb-$s text-callout">
          <label className="flex items-center gap-$xs">
            Select on
            <select
              className="demo-select-on"
              aria-label="Select on"
              value={selectOn}
              onChange={(event) => setSelectOn(event.target.value as SelectOn)}
            >
              <option value="row">row</option>
              <option value="control">control</option>
            </select>
          </label>
          <label className="flex items-center gap-$xs">
            <input
              type="checkbox"
              className="demo-custom-select"
              checked={ownControls}
              onChange={(event) => setOwnControls(event.target.checked)}
            />
            Custom selection controls
          </label>
        </div>
      )}
      <div
        ref={box}
        data-testid="table-wrap"
        className="relative flex flex-col flex-1 mx-$l mb-$l min-h-0 min-w-0 border-1 rounded-r2 layer-0 overflow-hidden"
      >
        {kind === "window" ? (
          <AsWindowTable {...options} selectOn={selectOn} />
        ) : (
          <AsTable
            {...options}
            selectOn={selectOn}
            rowActionsColumn={actionsColumn}
            virtualRowHeight={36}
            virtualOverscan={10}
            renderSelectHeader={ownControls ? ownSelectHeader : undefined}
            renderSelectCell={ownControls ? ownSelectCell : undefined}
          />
        )}
        {isLoading && (
          <div className="absolute inset-0 grid place-items-center text-current/60">Loading…</div>
        )}
      </div>
      {kind === "infinite-scroll" && <InfiniteScroll container={box} />}
      {kind === "virtual" && mode === "pagination" && <TablePagination />}
    </>
  );
}

/** Marks the page's own `<table>` for the end-to-end specs: a value help has one too. */
function useMainTableMark(box: RefObject<HTMLElement | null>) {
  useEffect(() => {
    box.current?.querySelector("table.as-table")?.setAttribute("data-as-main-table", "true");
  });
}

const ownSelectHeader = ({ state, toggle, selectedCount }: AsSelectHeaderState) =>
  state && (
    <button
      type="button"
      className="demo-select-all"
      role="checkbox"
      aria-checked={state === "all" ? "true" : state === "some" ? "mixed" : "false"}
      aria-label="Select all rows"
      data-state={state}
      onClick={(event) => {
        event.stopPropagation();
        toggle();
      }}
    >
      {selectedCount}
    </button>
  );

const ownSelectCell = ({ selected, selectable, reason, toggle, index }: AsSelectCellState) => (
  <button
    type="button"
    className="demo-select-row"
    role="checkbox"
    aria-checked={selected}
    aria-label="Select row"
    disabled={!selectable}
    title={reason}
    data-index={index}
    onClick={(event) => {
      event.stopPropagation();
      toggle();
    }}
  >
    {selected ? "on" : "off"}
  </button>
);
