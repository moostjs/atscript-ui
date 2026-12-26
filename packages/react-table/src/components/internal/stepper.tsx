import type { ComponentPropsWithRef } from "react";
import { useAsLocale } from "@atscript/react-form/locale";
import type { TotalRow } from "@atscript/ui-core/table";
import type { AsTotalList } from "../../hooks";
import { ChoiceItems, GroupingMenu } from "./grouping-menu";

export interface StepperProps {
  row: TotalRow;
  totals: AsTotalList;
}

/** `< Sum >`: the function of a total. An arrow or a swipe steps, a press on the word lists all. */
export function Stepper({ row, totals }: StepperProps) {
  const word = <Word row={row} totals={totals} />;
  return (
    <span className="as-stepper" {...totals.getStepperProps(row)}>
      <Arrow row={row} totals={totals} by={-1} />
      {row.next ? (
        <GroupingMenu label={row.text} button={word}>
          <ChoiceItems
            choices={row.fns}
            chosen={row.total.fn}
            onSelect={(fn) => totals.setFn(row.id, fn)}
          />
        </GroupingMenu>
      ) : (
        word
      )}
      <Arrow row={row} totals={totals} by={1} />
    </span>
  );
}

function Arrow({ row, totals, by }: StepperProps & { by: -1 | 1 }) {
  const { t } = useAsLocale();
  const [fn, text, icon] =
    by < 0
      ? [row.previous, "UI_GROUP_FN_PREVIOUS", "left"]
      : [row.next, "UI_GROUP_FN_NEXT", "right"];
  // Without another function it keeps the words below each other.
  if (!fn) return <span className="as-stepper-arrow" />;
  return (
    <button
      type="button"
      className="as-stepper-arrow"
      tabIndex={-1}
      aria-label={`${row.label}, ${t(text)}: ${fn.label}`}
      onClick={() => totals.step(row.id, by)}
    >
      <span className={`as-stepper-arrow-icon i-as-chevron-${icon}`} aria-hidden="true" />
    </button>
  );
}

/** The function, between the two a swipe brings. `props` are those of the menu it opens. */
function Word({ row, totals, ...props }: StepperProps & ComponentPropsWithRef<"button">) {
  const { onKeyDown, ...own } = totals.getWordProps(row);
  return (
    <button
      type="button"
      className="as-stepper-word"
      disabled={!row.next}
      {...props}
      {...own}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        props.onKeyDown?.(event);
      }}
    >
      {/* All words unseen on one another: every control is as wide as the longest. */}
      <span className="as-stepper-size" aria-hidden="true">
        {totals.words.map((word) => (
          <span key={word}>{word}</span>
        ))}
      </span>
      <span className="as-stepper-track" data-as-track="" aria-hidden="true">
        <span className="as-stepper-face">{row.previous?.word}</span>
        <span className="as-stepper-face">{row.word}</span>
        <span className="as-stepper-face">{row.next?.word}</span>
      </span>
    </button>
  );
}
