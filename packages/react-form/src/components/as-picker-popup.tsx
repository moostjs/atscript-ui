import { useEffect, useRef, type ReactElement, type ReactNode, type RefObject } from "react";
import { Popover } from "radix-ui";
import { focusQuietly, keepTabInDialog } from "@atscript/ui-core/form";
import { useAsOutsidePress } from "../hooks";

export interface AsPickerPopupProps {
  open: boolean;
  onClose: () => void;
  /** The input and what belongs to it: the list is as wide, and a press there is not outside. */
  anchor: ReactElement;
  anchorRef: RefObject<HTMLElement | null>;
  /** The input: it keeps the focus while the list opens, and has it again after Escape in the list. */
  inputRef: RefObject<HTMLElement | null>;
  className?: string | undefined;
  /** Which side of a list wider than the input lines up with it. Default `"center"`. */
  align?: "start" | "center" | "end" | undefined;
  /**
   * The element to put the popup at the end of, for an input in a box that cuts off what is
   * larger. Left out, the popup is in the page where the input is: then it lies above a dialog the
   * input is in and scrolls there, and Tab goes from the input to the buttons below the list.
   */
  container?: HTMLElement | null | undefined;
  children: ReactNode;
}

/**
 * The popup of a picker, below its input, with the list of `useAsPicker` in it for example.
 * Escape and a press outside close it, and nothing around it; so does Tab out of it.
 */
export function AsPickerPopup(props: AsPickerPopupProps) {
  const { open, onClose, anchor, anchorRef, inputRef, className, container, children } = props;
  const content = useRef<HTMLDivElement>(null);
  const isInside = (target: EventTarget | null) =>
    [content, anchorRef].some((part) => part.current?.contains(target as Node));
  useAsOutsidePress(open, isInside, onClose);
  // While it is open, and until it has faded out, the dialog around it leaves Tab to it.
  useEffect(() => {
    const field = anchorRef.current;
    field?.addEventListener("keydown", keepTabInDialog);
    return () => field?.removeEventListener("keydown", keepTabInDialog);
  }, [open, anchorRef]);
  const popup = (
    <Popover.Content
      ref={content}
      // The list inside says what it is; this is no dialog.
      role={undefined}
      className={className}
      side="bottom"
      align={props.align}
      sideOffset={4}
      // The focus stays in the input.
      onOpenAutoFocus={(event) => event.preventDefault()}
      onCloseAutoFocus={(event) => event.preventDefault()}
      // Radix would send Tab from the last button of the popup back to the first.
      onKeyDownCapture={(event) => {
        if (event.key !== "Tab") return;
        event.stopPropagation();
        keepTabInDialog(event.nativeEvent);
      }}
      onEscapeKeyDown={() => {
        const { activeElement, body } = document;
        // Nothing has the focus once the button that had it is disabled.
        if (activeElement === body || content.current?.contains(activeElement)) {
          focusQuietly(inputRef.current);
        }
      }}
      // `useAsOutsidePress` has closed it for one outside. Radix tells of a press at its click, when
      // the button in the anchor, a "×", may be gone and would count as outside.
      onPointerDownOutside={(event) => event.preventDefault()}
      onInteractOutside={(event) => {
        if (isInside(event.target)) event.preventDefault();
      }}
    >
      {children}
    </Popover.Content>
  );
  return (
    <Popover.Root open={open} onOpenChange={(next) => next || onClose()}>
      <Popover.Anchor asChild>{anchor}</Popover.Anchor>
      {container ? <Popover.Portal container={container}>{popup}</Popover.Portal> : popup}
    </Popover.Root>
  );
}
