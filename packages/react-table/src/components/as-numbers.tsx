import { useRef, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { TotalNumber } from "@atscript/ui-core/table";
import { cx } from "../class-names";
import { useTableTotals, type UseTableTotalsOptions } from "../hooks";
import { FailedText, TotalLabel } from "./internal/analytical-parts";
import { Custom } from "./internal/custom";
import { useRetryFocus } from "./internal/retry-focus";

export interface AsNumbersProps
  extends Pick<UseTableTotalsOptions, "totals">, Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** What a number shows, in place of its label and lines. */
  children?: ((number: TotalNumber) => ReactNode) | undefined;
}

/**
 * The totals over all rows of a table as a few large numbers: those of its `grouping`, or `totals`
 * of its own. Inside `<AsTableRoot>` with a `grouping`. Other attributes (`id`, `className`, `data-…`)
 * go to its outer element.
 */
export function AsNumbers({ totals, children, className, ...attributes }: AsNumbersProps) {
  const { t } = useAsLocale();
  const loaded = useTableTotals({ totals });
  const { numbers, loading, outdated, error } = loaded;
  const list = useRef<HTMLDListElement>(null);
  const retry = useRetryFocus(loaded, () => list.current);
  if (error) {
    return (
      <div {...attributes} className={cx("as-numbers-error", className)} role="alert">
        <FailedText error={error} text={t("UI_GROUP_TOTALS_FAILED")} onRetry={retry} />
      </div>
    );
  }
  if (!loading && numbers.length === 0) return null;
  return (
    <dl
      ref={list}
      {...attributes}
      className={cx("as-numbers", outdated && "as-numbers-busy", className)}
      aria-busy={loading || undefined}
    >
      {numbers.map((number) => (
        <div key={number.key} className="as-numbers-item">
          {children ? <Custom render={children} state={number} /> : <Item number={number} />}
        </div>
      ))}
    </dl>
  );
}

const Item = ({ number: { label, fn, lines, lineCount, loading } }: { number: TotalNumber }) => (
  <>
    <dt className="as-numbers-label">
      <TotalLabel label={label} fn={fn} />
    </dt>
    {/* It keeps its height when a filter leaves fewer currencies. */}
    <dd className="as-numbers-value" style={{ "--as-numbers-lines": lineCount } as CSSProperties}>
      {loading && <span className="as-numbers-line as-numbers-line-loading" aria-hidden="true" />}
      {lines.map(({ key, text }) => (
        <span key={key} className="as-numbers-line">
          {text}
        </span>
      ))}
    </dd>
  </>
);
