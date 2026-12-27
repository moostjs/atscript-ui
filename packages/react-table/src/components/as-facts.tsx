import { Fragment, type HTMLAttributes } from "react";
import type { TableDef } from "@atscript/ui";
import type { Fact } from "@atscript/ui-table";
import { cx } from "../class-names";
import { useAsFacts } from "../hooks";

export interface AsFactsProps extends Omit<HTMLAttributes<HTMLDListElement>, "children"> {
  /** The compiled type of the record. */
  type?: TableDef["type"] | undefined;
  /** The record; without one the names stand there alone, for as long as it loads. */
  row?: object | null | undefined;
  /** The paths of the fields, in this order. Default: those with `@ui.dict.attr`. */
  fields?: readonly string[] | undefined;
  /** In place of `type`, `row` and `fields`: the names and texts themselves (`recordFacts`). */
  facts?: readonly Fact[] | undefined;
  /** The record is on its way: a bar in place of each value that is missing. */
  loading?: boolean | undefined;
}

/**
 * Some fields of one record, each with its name, written as a table writes them:
 * `<AsFacts type={Customer} row={customer} fields={["city", "openAmount"]} />`. Works anywhere on a
 * page, with a table or without. Other attributes go to its element.
 */
export function AsFacts({
  type,
  row,
  fields,
  facts,
  loading = false,
  className,
  ...attributes
}: AsFactsProps) {
  const shown = useAsFacts(facts ? undefined : type, row, fields);
  return (
    <dl {...attributes} className={cx("as-facts", className)} aria-busy={loading || undefined}>
      {(facts ?? shown).map(({ path, label, text, isNumber }) => (
        <Fragment key={path}>
          <dt className="as-facts-label">{label}</dt>
          <dd className={cx("as-facts-value", isNumber && "as-facts-number")}>
            {valueOf(text, loading)}
          </dd>
        </Fragment>
      ))}
    </dl>
  );
}

function valueOf(text: string | undefined, loading: boolean) {
  if (text === undefined && loading) return <span className="as-facts-bar" />;
  if (text === "") return <span className="as-facts-empty">–</span>;
  // A space keeps the line, so that nothing moves when the value comes.
  return text ?? "\u00a0";
}
