import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Popover } from "radix-ui";
import { useAsOutsidePress } from "@atscript/react-form";

export interface AsJsonPopoverProps {
  value: unknown;
  label: string;
  /** What the button shows. */
  children: ReactNode;
}

/** A button of a cell with an object or a list, and a popover with its JSON. */
export function AsJsonPopover({ value, label, children }: AsJsonPopoverProps) {
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const isInside = (target: EventTarget | null) =>
    [button, content].some((part) => part.current?.contains(target as Node));
  useAsOutsidePress(open, isInside, () => setOpen(false));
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
        onClick={() => {
          setMounted(true);
          setOpen(!open);
        }}
      >
        {children}
      </button>
      {mounted && (
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Anchor virtualRef={button as never} />
          <Popover.Portal>
            <Popover.Content
              ref={content}
              id={id}
              className="as-cell-json-popup"
              align="start"
              sideOffset={4}
              collisionPadding={8}
              onInteractOutside={(event) => {
                if (isInside(event.target)) event.preventDefault();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                const { activeElement, body } = document;
                // Not after a press on something else that took the focus.
                if (!activeElement || activeElement === body) button.current?.focus();
              }}
            >
              <Json value={value} />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
      )}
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
