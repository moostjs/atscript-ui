import { useLayoutEffect, useRef } from "react";
import { AsFieldShell, useAsTextInput, type TAsComponentProps } from "@atscript/react-form";

/** A textarea as high as its text, for every text of a form, or for the fields of type `bio`. */
export function DemoGrowingTextarea(props: TAsComponentProps<string | null>) {
  const { value, onChange, onBlur, inputId, name, label, error } = props;
  const element = useRef<HTMLTextAreaElement>(null);
  const text = useAsTextInput(value, onChange);
  useLayoutEffect(() => {
    const { current } = element;
    if (!current) return;
    current.style.height = "auto";
    current.style.height = `${Math.min(current.scrollHeight, 300)}px`;
  }, [text.inputProps.value]);
  return (
    <AsFieldShell {...props} data-testid="demo-growing-textarea">
      <textarea
        {...text.inputProps}
        ref={element}
        id={inputId}
        className="min-h-[60px] max-h-[300px] resize-none overflow-y-auto leading-[1.45]"
        rows={2}
        name={name}
        placeholder={props.placeholder}
        disabled={props.disabled}
        readOnly={props.readonly}
        aria-required={props.required || undefined}
        aria-invalid={!!error || undefined}
        aria-describedby={props.ariaDescribedBy}
        aria-label={label ? undefined : name}
        onBlur={onBlur}
      />
    </AsFieldShell>
  );
}
