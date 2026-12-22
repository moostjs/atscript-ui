import type { KeyboardEvent } from "react";
import { AsFieldShell, type TAsComponentProps } from "@atscript/react-form";
import { leavesGroup } from "./leaves-group";

const PALETTE = [
  "#ef4444",
  "#f97316",
  "#facc15",
  "#22c55e",
  "#0ea5e9",
  "#6366f1",
  "#a855f7",
  "#64748b",
];
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };

/** One color of a palette, as its hex text. */
export function DemoColorSwatch(props: TAsComponentProps<string | null>) {
  const { value, onChange, onBlur, disabled, inputId } = props;

  function onKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const step = STEPS[event.key];
    if (!step) return;
    event.preventDefault();
    const swatches = event.currentTarget.parentElement!.querySelectorAll("button");
    swatches[(index + step + PALETTE.length) % PALETTE.length]!.focus();
  }

  return (
    <AsFieldShell {...props} data-testid="demo-color-swatch">
      <div
        className="inline-flex flex-wrap gap-$s"
        role="radiogroup"
        aria-label={props.label || props.name}
        aria-describedby={props.ariaDescribedBy}
        aria-required={props.required || undefined}
        aria-invalid={!!props.error || undefined}
        onBlur={leavesGroup(onBlur)}
      >
        {PALETTE.map((hex, index) => (
          <button
            key={hex}
            id={index === 0 ? inputId : undefined}
            type="button"
            role="radio"
            className={`demo-swatch appearance-none size-[2em] rounded-full p-0 cursor-pointer border-1 border-current/10 transition-transform duration-100 hover:not-disabled:scale-110 disabled-soft current-outline-hl focus-visible:outline focus-visible:i8-apply-outline ${value === hex ? "scope-primary outline i8-apply-outline current-outline-hl" : ""}`}
            style={{ backgroundColor: hex }}
            aria-label={hex}
            aria-checked={value === hex}
            disabled={disabled}
            onClick={() => onChange(hex)}
            onKeyDown={(event) => onKeyDown(event, index)}
          />
        ))}
      </div>
    </AsFieldShell>
  );
}
