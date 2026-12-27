import { useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { GroupingTotal } from "@atscript/ui-table";
import type {
  Kpi,
  KpiLine,
  KpiLinePoint,
  KpiSwitch,
  TableKpisOptions,
} from "@atscript/ui-core/table";
import { cx } from "../class-names";
import { kpiPointAt, useTableKpis, useTableState } from "../hooks";
import { AsStatusBadge } from "./as-status-badge";
import { FailedText } from "./internal/analytical-parts";
import { Custom } from "./internal/custom";
import { useKeptFocus } from "./internal/kept-focus";
import { OfflineNote } from "./internal/offline-note";
import { SearchNote } from "./internal/search-note";

export interface AsKpisProps
  extends TableKpisOptions, Omit<HTMLAttributes<HTMLElement>, "children"> {
  /**
   * The user has chosen another tile: its `total`, as `tiles` has it. With this or with `total` the
   * tiles are buttons.
   */
  onTotalChange?: ((total: string | GroupingTotal) => void) | undefined;
  /** The content of a tile, in place of its name, number, change and line: elements for a `<button>`. */
  renderTile?: ((kpi: Kpi) => ReactNode) | undefined;
}

/**
 * A few key figures as tiles: one large number each, whether it is better or worse than in the
 * period before, and the last months as a line. `compare` says what with; the page says which way
 * is good. The currency is one for the tiles and all charts of the table, and a tile can choose what
 * the charts show. Inside `<AsTableRoot>` with a `grouping`:
 *
 * ```tsx
 * <AsKpis
 *   compare="year"
 *   tiles={[{ total: "revenue", better: "more" }, { total: "shippingCost", better: "less" }]}
 *   total={total}
 *   onTotalChange={setTotal}
 * />
 * <AsChart by="country" total={total} />
 * ```
 *
 * A user who may not see any of the totals gets no tiles. Other attributes (`id`, `className`,
 * `data-…`) go to its `<section>`. For tiles of your own: `useTableKpis`.
 */
export function AsKpis(props: AsKpisProps) {
  const { tiles, date, compare, total, onTotalChange, renderTile, className, ...rest } = props;
  const { t } = useAsLocale();
  const kpis = useTableKpis({ tiles, date, compare, total });
  const { period, hasLines, loading, outdated, error, searchNote, offlineNote } = kpis;
  /** Nothing can ask for the fields of the table a second time. */
  const isUnknown = useTableState((state) => !!state.metadataError);
  const root = useKeptFocus();
  if (kpis.hasNothing) return null;
  const isButton = total !== undefined || !!onTotalChange;
  return (
    <section
      ref={root}
      aria-label={t("UI_KPI_TITLE")}
      {...rest}
      className={cx("as-kpis", className)}
      aria-busy={(loading && !outdated) || undefined}
    >
      {kpis.hasHead && (
        <div className="as-kpis-head">
          {/* Always there: a screen reader hears only of what changes in it. */}
          <p className="as-kpis-period" role="status">
            {period && (
              <>
                <b>{period.text}</b>
                {` ${[period.note, period.lines].filter(Boolean).join(" ")}`}
              </>
            )}
          </p>
          {kpis.switches.map((one) => (
            <Switch key={one.key} of={one} />
          ))}
        </div>
      )}
      {offlineNote && <OfflineNote note={offlineNote} />}
      <div className="as-kpis-body">
        <div className={cx("as-kpis-tiles", outdated && "as-kpis-busy")}>
          {kpis.tiles.map((kpi) => {
            const content = renderTile ? (
              <Custom render={renderTile} state={kpi} />
            ) : (
              <Tile kpi={kpi} hasLine={hasLines} />
            );
            const title = kpi.exact || (searchNote && t("UI_GROUP_NO_SEARCH"));
            return isButton ? (
              <button
                key={kpi.key}
                type="button"
                className="as-kpi as-card"
                aria-pressed={kpi.isChosen}
                title={title}
                onClick={() => {
                  if (!kpi.isChosen) onTotalChange?.(kpi.asked);
                }}
              >
                {content}
              </button>
            ) : (
              <div key={kpi.key} className="as-kpi as-card" title={title}>
                {content}
              </div>
            );
          })}
        </div>
        {searchNote === "says" && (
          <div className="as-kpis-error as-card" role="status">
            <SearchNote note={searchNote} onClear={kpis.clearSearch} />
          </div>
        )}
        {searchNote === "quiet" && <span className="as-sr-only">{t("UI_GROUP_NO_SEARCH")}</span>}
        {error && (
          <div className="as-kpis-error as-card" role="alert">
            <FailedText
              error={error}
              text={t("UI_KPI_FAILED")}
              onRetry={isUnknown ? undefined : kpis.refresh}
            />
          </div>
        )}
      </div>
    </section>
  );
}

function Switch({ of: { label, refs, ref: shown, isList, set } }: { of: KpiSwitch }) {
  const { t } = useAsLocale();
  if (isList) {
    return (
      <span className="as-segment-select-wrap">
        <select
          className="as-segment-select"
          aria-label={label}
          value={shown ?? ""}
          onChange={(event) => set(event.target.value)}
        >
          {refs.map(({ value, text, isDisabled }) => (
            <option key={value} value={value} disabled={isDisabled}>
              {text}
            </option>
          ))}
        </select>
        <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="as-segment" role="group" aria-label={label}>
      {refs.map(({ value, text, isDisabled }) => (
        <button
          key={value}
          type="button"
          className="as-segment-btn"
          aria-pressed={value === shown}
          disabled={isDisabled}
          title={isDisabled ? t("UI_KPI_NO_ROWS") : undefined}
          onClick={() => set(value)}
        >
          {text}
        </button>
      ))}
    </span>
  );
}

/** Only `<span>`s: the tile may be a button. */
function Tile({ kpi, hasLine }: { kpi: Kpi; hasLine: boolean }) {
  const { label, refText, text, line, loading } = kpi;
  /** The month under the pointer. By its key: with other numbers it is the same month. */
  const [month, setMonth] = useState<string>();
  const point = line?.points.find(({ key }) => key === month);
  return (
    <>
      <span className="as-kpi-label">
        {/* The label of the field comes with the table definition. */}
        <span className="as-kpi-name">{label || <Bone />}</span>
        {refText && <span className="as-kpi-ref">{refText}</span>}
      </span>
      <span
        className="as-kpi-amount"
        style={{ "--as-kpi-chars": text.length || undefined } as CSSProperties}
      >
        {loading.number ? <Bone /> : <span className="as-kpi-amount-text">{text}</span>}
      </span>
      <span className="as-kpi-change">
        <Change kpi={kpi} point={point} />
      </span>
      {hasLine && (
        <span
          className="as-kpi-line"
          aria-hidden="true"
          onPointerMove={(event) => setMonth(kpiPointAt(line, event)?.key)}
          onPointerLeave={() => setMonth(undefined)}
        >
          {loading.number ? <Bone /> : line && <Line line={line} dot={point ?? line.end} />}
        </span>
      )}
    </>
  );
}

function Change({ kpi, point }: { kpi: Kpi; point: KpiLinePoint | undefined }) {
  const { change, loading } = kpi;
  if (point) return <span className="as-kpi-note">{point.text}</span>;
  if (!change) return loading.number ? <Bone /> : null;
  const { text, status, note } = change;
  return (
    <>
      {status ? (
        <AsStatusBadge status={status.status} text={status.text}>
          {text}
        </AsStatusBadge>
      ) : (
        text && (
          <span className="as-status-badge" data-as-status="neutral">
            {text}
          </span>
        )
      )}
      <span className="as-kpi-note">{note}</span>
    </>
  );
}

const Line = ({ line, dot }: { line: KpiLine; dot: KpiLinePoint }) => (
  <>
    <svg className="as-chart-lines" viewBox="0 0 100 100" preserveAspectRatio="none">
      <path className="as-kpi-area" d={line.area} />
      <path className="as-chart-line" d={line.path} />
    </svg>
    <span
      className="as-chart-dot"
      style={{ left: `${dot.x}%`, "--as-chart-y": `${dot.y}%` } as CSSProperties}
    />
  </>
);

const Bone = () => <span className="as-kpi-bone" />;
