import { useRef, useState, type KeyboardEvent } from "react";
import { AsFieldShell, type TAsComponentProps } from "@atscript/react-form";
import { boxClass, leavesGroup } from "./leaves-group";

/** Texts as pills, with an input for the next one. */
export function DemoTagInput(props: TAsComponentProps<string[] | null>) {
  const { value, onChange, onBlur, disabled, readonly, inputId, name, label, error } = props;
  const tags = value ?? [];
  const [draft, setDraft] = useState("");
  const input = useRef<HTMLInputElement>(null);

  function add() {
    const tag = draft.trim();
    if (!tag) return;
    if (!tags.includes(tag)) onChange([...tags, tag]);
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      add();
    } else if (event.key === "Backspace" && draft === "" && tags.length > 0) {
      event.preventDefault();
      onChange(tags.slice(0, -1));
    }
  }

  return (
    <AsFieldShell {...props} data-testid="demo-tag-input">
      <div
        className={boxClass(
          error,
          `flex flex-wrap items-center gap-$xs px-$xs py-$xs min-h-fingertip-m cursor-text ${disabled ? "disabled-soft cursor-not-allowed" : ""}`,
        )}
        onBlur={leavesGroup(() => {
          add();
          onBlur();
        })}
        onClick={(event) => {
          if (event.target === event.currentTarget) input.current?.focus();
        }}
      >
        {tags.map((tag, index) => (
          <span
            key={tag}
            className="inline-flex items-center gap-$xxs pl-$s pr-$xxs py-$xxs rounded-base layer-2 text-callout whitespace-nowrap"
          >
            <span>{tag}</span>
            <button
              type="button"
              className="c8-chrome inline-grid place-items-center size-[1.5em] rounded-full appearance-none border-0 p-0 cursor-pointer text-body-l leading-[1] disabled-soft"
              aria-label={`Remove ${tag}`}
              disabled={disabled}
              onClick={() => onChange(tags.filter((_tag, at) => at !== index))}
            >
              ×
            </button>
          </span>
        ))}
        <input
          id={inputId}
          ref={input}
          type="text"
          className="demo-tag-input-field !flex-1 !min-w-[8em] !w-auto !h-auto !bg-transparent !border-0 !rounded-none !outline-none !ring-0 !shadow-none !px-$xxs !py-$xxs !layer-0 !text-scope-dark-0 dark:!text-scope-light-0"
          value={draft}
          placeholder={tags.length ? "" : (props.placeholder ?? "Add a tag…")}
          name={name}
          disabled={disabled}
          readOnly={readonly}
          aria-required={props.required || undefined}
          aria-invalid={!!error || undefined}
          aria-describedby={props.ariaDescribedBy}
          aria-label={label ? undefined : name}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={onKeyDown}
        />
      </div>
    </AsFieldShell>
  );
}
