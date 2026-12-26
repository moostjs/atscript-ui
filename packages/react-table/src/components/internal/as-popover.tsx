import { useRef, useState, type ReactNode, type RefObject } from "react";
import { Popover } from "radix-ui";
import { useAsOutsidePress } from "@atscript/react-form";

export interface AsPopoverProps {
  open: boolean;
  onClose: () => void;
  /** The button that opens it: it is placed below, and the button has the focus again after it. */
  button: RefObject<HTMLElement | null>;
  id: string;
  className: string;
  /** The id of its title; without one, `label`. */
  labelledBy?: string;
  /** Its name. */
  label?: string;
  align: "start" | "end";
  /** It stays open whatever is pressed or focused: something it opened lies above it. */
  held?: boolean;
  /** What is pressed belongs to it, though it stands elsewhere: a menu of one of its buttons. */
  isOwn?: (target: Element) => boolean;
  /** It opens and focuses its first control; `event.preventDefault()` keeps the focus. */
  onOpenAutoFocus?: (event: Event) => void;
  /** It gives the focus back; `event.preventDefault()` keeps it from that. */
  onCloseAutoFocus?: (event: Event) => void;
  children: ReactNode;
}

/**
 * A popover below its button. Nothing is rendered before the first opening. A press outside closes
 * it and nothing around it.
 */
export function AsPopover(props: AsPopoverProps) {
  const { open, onClose, button, id, className, align, held, isOwn, children } = props;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const content = useRef<HTMLDivElement>(null);
  const isInside = (target: EventTarget | null) =>
    [button, content].some((part) => part.current?.contains(target as Node)) ||
    (!!isOwn && target instanceof Element && isOwn(target));
  useAsOutsidePress(open && !held, isInside, onClose);
  if (!mounted) return null;
  return (
    <Popover.Root open={open} onOpenChange={(next) => next || onClose()}>
      <Popover.Anchor virtualRef={button as RefObject<HTMLElement>} />
      <Popover.Portal>
        <Popover.Content
          ref={content}
          id={id}
          className={className}
          aria-labelledby={props.labelledBy}
          aria-label={props.label}
          align={align}
          sideOffset={4}
          collisionPadding={8}
          onOpenAutoFocus={props.onOpenAutoFocus}
          onCloseAutoFocus={(event) => {
            props.onCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            event.preventDefault();
            if (hasNoFocus()) button.current?.focus();
          }}
          onInteractOutside={(event) => {
            if (held || isInside(event.target)) event.preventDefault();
          }}
        >
          {children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/** What had the focus is gone, and nothing else took it. */
export function hasNoFocus(): boolean {
  const { activeElement, body } = document;
  return !activeElement || activeElement === body;
}
