import type { HTMLAttributes, ReactNode } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { TotalNumber } from "@atscript/ui-core/table";
import { cx } from "../class-names";
import { useTableTotals, type UseTableTotalsOptions } from "../hooks";
import { FailedText, TotalLabel } from "./internal/analytical-parts";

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
  const { numbers, loading, outdated, error, refresh } = useTableTotals({ totals });
  if (error) {
    return (
      <div {...attributes} className={cx("as-numbers-error", className)} role="alert">
        <FailedText error={error} text={t("UI_GROUP_TOTALS_FAILED")} onRetry={refresh} />
      </div>
    );
  }
  return (
    <dl
      {...attributes}
      className={cx("as-numbers", outdated && "as-numbers-busy", className)}
      aria-busy={loading || undefined}
    >
      {numbers.map((number) => (
        <div key={number.key} className="as-numbers-item">
          {children ? <Custom render={children} number={number} /> : <Item number={number} />}
        </div>
      ))}
    </dl>
  );
}

/** A component around the app's function, so that it may use hooks. */
const Custom = (props: { render: (number: TotalNumber) => ReactNode; number: TotalNumber }) =>
  props.render(props.number);

const Item = ({ number: { label, fn, lines, loading } }: { number: TotalNumber }) => (
  <>
    <dt className="as-numbers-label">
      <TotalLabel label={label} fn={fn} />
    </dt>
    <dd className="as-numbers-value">
      {loading && <span className="as-numbers-line as-numbers-line-loading" aria-hidden="true" />}
      {lines.map(({ key, text }) => (
        <span key={key} className="as-numbers-line">
          {text}
        </span>
      ))}
    </dd>
  </>
);
