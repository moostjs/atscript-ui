import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { AsPopover } from "./as-popover";

export interface AsJsonPopoverProps {
  value: unknown;
  label: string;
  /** What the button shows. */
  children: ReactNode;
}

/** A button of a cell with an object or a list, and a popover with its JSON. */
export function AsJsonPopover({ value, label, children }: AsJsonPopoverProps) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={button}
        type="button"
        className="as-cell-json-trigger"
        aria-label={label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-state={open ? "open" : "closed"}
        onClick={() => setOpen(!open)}
      >
        {children}
      </button>
      <AsPopover
        open={open}
        onClose={() => setOpen(false)}
        button={button}
        id={id}
        className="as-cell-json-popup"
        align="start"
      >
        <Json value={value} />
      </AsPopover>
    </>
  );
}

function Json({ value }: { value: unknown }) {
  const text = useMemo(() => {
    try {
      return JSON.stringify(value, null, 2);
    } catch {
      // It refers to itself.
      return String(value);
    }
  }, [value]);
  return (
    <pre className="as-cell-json-pre">
      <code>{text}</code>
    </pre>
  );
}
