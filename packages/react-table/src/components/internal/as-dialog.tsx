import { useEffect, useRef, type KeyboardEvent, type ReactElement, type ReactNode } from "react";
import { AlertDialog, Dialog } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";

export interface AsDialogProps {
  open: boolean;
  onClose: () => void;
  /** It asks something that has to be answered: a press beside it does nothing. */
  alert?: boolean;
  overlayClassName: string;
  className: string;
  /** Finds what gets the focus when it opens. Left out: the first control. */
  firstFocus?: (content: HTMLElement) => HTMLElement | null | undefined;
  /** The same at once: it focuses by itself what is there, and the dialog has the focus until then. */
  onOpenAutoFocus?: (content: HTMLElement) => void;
  onKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** Escape closes it, before what is inside hears the key; `event.preventDefault()` keeps it open. */
  onEscapeKeyDown?: (event: globalThis.KeyboardEvent) => void;
  /** It gives the focus back; `event.preventDefault()` to put it elsewhere. */
  onCloseAutoFocus?: (event: Event) => void;
  /** It is closed, and out of the page. */
  onLeft?: () => void;
  children: ReactNode;
}

/** A dialog over the page. The control that had the focus has it again when it closes. */
export function AsDialog(props: AsDialogProps) {
  const { open, onClose, alert, overlayClassName, className, firstFocus, onKeyDown, onLeft } =
    props;
  const Parts = alert ? AlertDialog : Dialog;
  const opener = useRef<HTMLElement | null>(null);
  return (
    <Parts.Root open={open} onOpenChange={(next) => next || onClose()}>
      <Parts.Portal>
        <Parts.Overlay className={overlayClassName} />
        <Parts.Content
          className={className}
          onKeyDown={onKeyDown}
          onEscapeKeyDown={props.onEscapeKeyDown}
          onOpenAutoFocus={(event) => {
            opener.current = openerOf(document.activeElement);
            if (!firstFocus && !props.onOpenAutoFocus) return;
            event.preventDefault();
            // What has the focus may be rendered a moment later, such as the panel of a tab.
            const content = event.currentTarget as HTMLElement;
            content.focus({ preventScroll: true });
            props.onOpenAutoFocus?.(content);
            if (firstFocus) focusSoon(content, firstFocus);
          }}
          onCloseAutoFocus={(event) => {
            props.onCloseAutoFocus?.(event);
            if (event.defaultPrevented) return;
            event.preventDefault();
            if (opener.current?.isConnected) opener.current.focus();
          }}
        >
          {onLeft && <Left onLeft={onLeft} />}
          {props.children}
        </Parts.Content>
      </Parts.Portal>
    </Parts.Root>
  );
}

/** Focuses what `find` finds in the dialog, once what is changing now is rendered. */
export function focusSoon(
  content: HTMLElement,
  find: NonNullable<AsDialogProps["firstFocus"]>,
): void {
  requestAnimationFrame(() => find(content)?.focus());
}

/** The control to go back to: for an entry of a menu, which is gone by then, the menu's button. */
function openerOf(element: Element | null): HTMLElement | null {
  const button = element?.closest("[role=menu]")?.getAttribute("aria-labelledby");
  return (button ? document.getElementById(button) : element) as HTMLElement | null;
}

/** Tells when the content is taken out of the page: Radix has no event for the end of the animation. */
function Left({ onLeft }: { onLeft: () => void }): null {
  const latest = useRef(onLeft);
  useEffect(() => {
    latest.current = onLeft;
  });
  useEffect(() => () => latest.current(), []);
  return null;
}

/** The button in the corner that closes the dialog. */
export function CloseButton({ className }: { className: string }): ReactElement {
  const { t } = useAsLocale();
  return (
    <Dialog.Close className={className} aria-label={t("UI_CLOSE")}>
      <span className="i-as-close" aria-hidden="true" />
    </Dialog.Close>
  );
}
