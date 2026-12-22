import {
  useEffect,
  useEffectEvent,
  useRef,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import { Popover } from "radix-ui";

export interface AsPickerPopupProps {
  open: boolean;
  onClose: () => void;
  /** The input and what belongs to it: the list is as wide, and a press there is not outside. */
  anchor: ReactElement;
  anchorRef: RefObject<HTMLElement | null>;
  className: string;
  children: ReactNode;
}

/**
 * The popup of a picker, below its input. It is in the page where the input is, not at the end of
 * the body: so it lies above a dialog the input is in, and scrolls there. Escape and a press
 * outside close it, and nothing around it.
 */
export function AsPickerPopup(props: AsPickerPopupProps) {
  const { open, onClose, anchor, anchorRef, className, children } = props;
  const content = useRef<HTMLDivElement>(null);
  const isInside = (target: EventTarget | null) =>
    [content, anchorRef].some((part) => part.current?.contains(target as Node));
  useOutsidePress(open, isInside, onClose);
  return (
    <Popover.Root open={open} onOpenChange={(next) => next || onClose()}>
      <Popover.Anchor asChild>{anchor}</Popover.Anchor>
      <Popover.Content
        ref={content}
        // The list inside says what it is; this is no dialog.
        role={undefined}
        className={className}
        side="bottom"
        sideOffset={4}
        // The focus stays in the input.
        onOpenAutoFocus={(event) => event.preventDefault()}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onInteractOutside={(event) => {
          if (isInside(event.target)) event.preventDefault();
        }}
      >
        {children}
      </Popover.Content>
    </Popover.Root>
  );
}

/**
 * Calls `close` for a press outside, and ends the press there: Radix gives one press to every
 * open layer, so it would close the popover or the dialog around the list too, with what was
 * typed in it.
 */
function useOutsidePress(
  open: boolean,
  isInside: (target: EventTarget | null) => boolean,
  close: () => void,
): void {
  const onPress = useEffectEvent((event: PointerEvent) => {
    if (isInside(event.target)) return;
    event.stopPropagation();
    close();
  });
  useEffect(() => {
    if (!open) return undefined;
    // On the window: before the listeners Radix has on the document.
    const listen = (event: PointerEvent) => onPress(event);
    window.addEventListener("pointerdown", listen, true);
    return () => window.removeEventListener("pointerdown", listen, true);
  }, [open]);
}
