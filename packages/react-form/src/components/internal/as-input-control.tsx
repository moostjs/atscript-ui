import type { FocusEvent } from "react";
import { codeOf, numberStep } from "@atscript/ui";
import { selectAll } from "@atscript/ui-core/form";
import { useAsTextInput, useTracked } from "../../hooks";
import type { AsComponentProps } from "../types";
import { controlProps } from "./control-props";

const noText = () => "";

/** A text, a password, a plain number or a textarea. */
export function AsInputControl(props: AsComponentProps) {
  const { type, value, readonly, placeholder, displayText, emptiedValue, onChange } = props;
  // Read-only, the value shows as text (`Berlin (BER)`), which may take a dictionary's row.
  const shownText = useTracked(readonly ? displayText : noText);
  const text = useAsTextInput(
    readonly ? shownText : (value as string | number),
    (typed) => onChange(typed === "" ? emptiedValue : type === "number" ? numberOf(typed) : typed),
    props,
  );
  const shared = { ...controlProps(props), ...text.inputProps, placeholder, readOnly: readonly };
  if (type === "textarea") return <textarea {...shared} maxLength={props.maxLength} />;
  // A number input would not show a text.
  const asText = readonly && type === "number" && shownText !== (codeOf(value) ?? "");
  const inputType = asText ? "text" : type;
  return (
    <input
      {...shared}
      type={inputType}
      step={inputType === "number" ? numberStep(props.field.prop) : undefined}
      autoComplete={props.autocomplete}
      onFocus={type === "number" ? selectText : undefined}
    />
  );
}

/** What a number input holds; its own text while that is no number. */
function numberOf(typed: string): string | number {
  const number = Number.parseFloat(typed);
  return Number.isNaN(number) ? typed : number;
}

/** The next key replaces a number; in a text it goes where the user clicked. */
function selectText(event: FocusEvent<HTMLInputElement>) {
  selectAll(event.currentTarget);
}
