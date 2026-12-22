import { useState, type KeyboardEvent } from "react";
import { AsFieldShell, type TAsComponentProps } from "@atscript/react-form";
import { leavesGroup } from "./leaves-group";

const STARS = [1, 2, 3, 4, 5];

/** A number from 1 to 5; the star it stands at clears it. */
export function DemoStarRating(props: TAsComponentProps<number | null>) {
  const { value, onChange, onBlur, disabled, inputId } = props;
  const [hovered, setHovered] = useState<number | null>(null);
  const shown = hovered ?? value ?? 0;
  const set = (stars: number) => onChange(stars < 1 ? null : Math.min(stars, STARS.length));
  const pick = (star: number) => onChange(value === star ? null : star);

  function onKeyDown(event: KeyboardEvent, star: number) {
    const actions: Record<string, () => void> = {
      ArrowRight: () => set((value ?? 0) + 1),
      ArrowUp: () => set((value ?? 0) + 1),
      ArrowLeft: () => set((value ?? 0) - 1),
      ArrowDown: () => set((value ?? 0) - 1),
      Backspace: () => onChange(null),
      Delete: () => onChange(null),
      Enter: () => pick(star),
      " ": () => pick(star),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  return (
    <AsFieldShell {...props} data-testid="demo-star-rating">
      <div
        className="inline-flex gap-$xxs"
        role="radiogroup"
        aria-label={props.label || props.name}
        aria-describedby={props.ariaDescribedBy}
        aria-required={props.required || undefined}
        aria-invalid={!!props.error || undefined}
        onBlur={leavesGroup(onBlur)}
        onMouseLeave={() => setHovered(null)}
      >
        {STARS.map((star) => (
          <button
            key={star}
            id={star === 1 ? inputId : undefined}
            type="button"
            role="radio"
            className={`demo-star-btn appearance-none bg-transparent border-0 p-$xxs rounded-base cursor-pointer leading-[0] text-current/30 transition-colors duration-120 disabled-soft current-outline-hl focus-visible:outline focus-visible:i8-apply-outline ${star <= shown ? "!text-current-hl scope-warn" : ""}`}
            aria-label={`${star} star${star === 1 ? "" : "s"}`}
            aria-checked={value === star}
            disabled={disabled}
            onClick={() => pick(star)}
            onMouseEnter={() => setHovered(star)}
            onFocus={() => setHovered(star)}
            onBlur={() => setHovered(null)}
            onKeyDown={(event) => onKeyDown(event, star)}
          >
            <svg
              viewBox="0 0 24 24"
              width="24"
              height="24"
              aria-hidden="true"
              fill={star <= shown ? "currentColor" : "none"}
              stroke="currentColor"
              strokeWidth="1.5"
              strokeLinejoin="round"
            >
              <path d="M12 2.5l2.9 6.55 7.1.6-5.4 4.7 1.65 6.95L12 17.7l-6.25 3.6L7.4 14.35 2 9.65l7.1-.6L12 2.5z" />
            </svg>
          </button>
        ))}
      </div>
    </AsFieldShell>
  );
}
