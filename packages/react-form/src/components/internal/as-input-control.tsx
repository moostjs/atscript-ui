import type { FocusEvent } from "react";
import { codeOf } from "@atscript/ui";
import { useAsTextInput } from "../../hooks/use-as-text-input";
import { useTracked } from "../../hooks/use-tracked";
import type { TAsComponentProps } from "../types";
import { controlProps } from "./control-props";

const noText = () => "";

/** A text, a password, a plain number or a textarea. */
export function AsInputControl(props: TAsComponentProps) {
  const { type, value, readonly, placeholder, displayText, emptiedValue, onChange } = props;
  // Read-only, the value shows as text (`Berlin (BER)`), which may take a dictionary's row.
  const shownText = useTracked(readonly ? displayText : noText);
  const text = useAsTextInput(readonly ? shownText : (value as string | number), (typed) =>
    onChange(typed === "" ? emptiedValue : type === "number" ? numberOf(typed) : typed),
  );
  const shared = { ...controlProps(props), ...text, placeholder, readOnly: readonly };
  if (type === "textarea") return <textarea {...shared} maxLength={props.maxLength} />;
  // A number input would not show a text.
  const asText = readonly && type === "number" && shownText !== (codeOf(value) ?? "");
  return (
    <input
      {...shared}
      type={asText ? "text" : type}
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
  event.currentTarget.select();
}
