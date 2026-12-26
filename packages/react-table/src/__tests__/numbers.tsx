import { useTableTotals, type UseTableTotalsOptions } from "../index";

/** The totals over all rows, as an app may draw them. */
export const Numbers = ({ totals }: UseTableTotalsOptions) =>
  useTableTotals({ totals }).numbers.map(({ key, label, lines, lineCount }) => (
    <p key={key}>{[label, ...lines.map((line) => line.text), `of ${lineCount}`].join(" ")}</p>
  ));
