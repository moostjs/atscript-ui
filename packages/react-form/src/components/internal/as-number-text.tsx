import { codeOf } from "@atscript/ui";
import { selectOnFocus } from "@atscript/ui-core/form";
import { useAsNumberInput, useTracked } from "../../hooks";
import type { AsComponentProps } from "../types";
import { controlProps } from "./control-props";

const noText = () => "";

/** A number in one text input, written as the locale does; the exact text of a decimal stays one. */
export function AsNumberText({ props, className }: { props: AsComponentProps; className: string }) {
  const { inputProps } = useAsNumberInput(props);
  // Read-only, the value may show with words (`Berlin (BER)`); between adornments it is a number.
  const mayHaveWords = props.readonly && !props.hasAdornment;
  const text = useTracked(mayHaveWords ? props.displayText : noText);
  const words = mayHaveWords && text !== (codeOf(props.value) ?? "") ? text : undefined;
  return (
    <input
      {...controlProps(props)}
      {...inputProps}
      value={words ?? inputProps.value}
      onFocus={words === undefined ? inputProps.onFocus : selectOnFocus}
      className={className}
      type="text"
      inputMode={props.inputmode ?? "decimal"}
      autoComplete={props.autocomplete ?? "off"}
      placeholder={props.placeholder}
      readOnly={props.readonly}
    />
  );
}
