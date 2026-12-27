import { selectOnFocus, useAsTextInput } from "@atscript/react-form";
import { useAsLocale } from "@atscript/react-form/locale";
import type { ColumnDef } from "@atscript/ui";
import type { FocusEventHandler } from "react";
import { cx } from "../../class-names";
import { useAsFilterInput, useAsTemporalValue, type UseAsFilterInputReturn } from "../../hooks";
import type { AsFilterInputProps } from "../types";

/** The value of one condition of the filter dialog, by what the column is filtered by. */
export function AsFilterInput(props: AsFilterInputProps) {
  const { t } = useAsLocale();
  const { condition, filterType } = props;
  const input = useAsFilterInput(props);
  // It keeps its place in the row.
  if (!input.needsInput) return <div className="as-filter-input-disabled" aria-hidden="true" />;
  if (filterType === "boolean") {
    return (
      <span className="as-select-wrap">
        <select
          className="as-filter-input as-filter-select"
          value={String(condition.value[0] ?? "")}
          onChange={(event) => input.selectBool(event.target.value)}
        >
          <option value="" disabled>
            {t("UI_SELECT_PLACEHOLDER")}
          </option>
          {input.boolOptions.map(({ key, label }) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
        <span className="as-select-caret i-as-chevron-down" aria-hidden="true" />
      </span>
    );
  }
  if (input.isTemporal) return <Temporal {...props} input={input} />;
  const box = (index: 0 | 1, placeholder: string) => (
    <Box
      attributes={input.inputAttrs}
      text={input.texts[index]}
      placeholder={placeholder}
      onText={(text) => input.type(index, text)}
      // The next key replaces a number, as in a form's number input.
      onFocus={filterType === "number" ? selectOnFocus : undefined}
    />
  );
  if (!input.isBetween) return box(0, t("UI_FILTER_VALUE_PLACEHOLDER"));
  return (
    <div className="as-filter-input-range">
      {box(0, t("UI_FILTER_FROM"))}
      <span className="as-filter-input-range-sep">&ndash;</span>
      {box(1, t("UI_FILTER_TO"))}
    </div>
  );
}

interface BoxProps {
  attributes: { type: string; step?: string };
  text: string;
  placeholder?: string | undefined;
  onText: (text: string) => void;
  onFocus?: FocusEventHandler<HTMLInputElement> | undefined;
}

const Box = ({ attributes, text, placeholder, onText, onFocus }: BoxProps) => (
  <input
    {...attributes}
    {...useAsTextInput(text, onText).inputProps}
    className="as-filter-input"
    placeholder={placeholder}
    onFocus={onFocus}
  />
);

/** Dates, with a button for the time when the column has one. */
function Temporal(props: AsFilterInputProps & { input: UseAsFilterInputReturn }) {
  const { column, condition, filterType, input } = props;
  const { t } = useAsLocale();
  const value = (index: number) => (
    <TemporalValue
      column={column}
      value={condition.value[index]}
      inputType={input.temporalInputType}
      onChange={(next) => input.setValue(index, next)}
    />
  );
  return (
    <div className="as-filter-input-temporal">
      {input.isBetween ? (
        <div className="as-filter-input-range">
          {value(0)}
          <span className="as-filter-input-range-sep">&ndash;</span>
          {value(1)}
        </div>
      ) : (
        value(0)
      )}
      {filterType === "datetime" && (
        <button
          type="button"
          className={cx(
            "as-filter-input-time-toggle",
            input.timeOn && "as-filter-input-time-toggle-on",
          )}
          aria-pressed={input.timeOn}
          aria-label={t("UI_FILTER_PICK_TIME")}
          title={t("UI_FILTER_PICK_TIME")}
          onClick={input.toggleTime}
        >
          <span className="i-as-clock" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

interface TemporalValueProps {
  column: ColumnDef;
  value: string | number | boolean | undefined;
  inputType: "date" | "datetime-local";
  onChange: (value: string) => void;
}

/** A date in its input; one the input cannot show, such as "last 7 days", in words. */
function TemporalValue({ column, value, inputType, onChange }: TemporalValueProps) {
  const { t } = useAsLocale();
  const { text, editable, label, resolve } = useAsTemporalValue(column, value, inputType);
  if (editable) return <Box attributes={{ type: inputType }} text={text} onText={onChange} />;
  return (
    <span className="as-filter-input-token" title={text}>
      <button
        type="button"
        className="as-filter-input-token-label"
        onClick={() => onChange(resolve())}
      >
        {label}
      </button>
      <button
        type="button"
        className="as-filter-input-token-remove"
        aria-label={t("UI_FILTER_CLEAR_VALUE")}
        onClick={() => onChange("")}
      >
        <span className="i-as-close" aria-hidden="true" />
      </button>
    </span>
  );
}
