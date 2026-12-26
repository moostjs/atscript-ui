import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentPropsWithoutRef,
  type ReactElement,
  type ReactNode,
  type Ref,
  type RefObject,
} from "react";
import { DropdownMenu, Slot } from "radix-ui";
import { useAsOutsidePress } from "@atscript/react-form";
import { hasNoFocus } from "./as-popover";

export interface AsMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The button that opens it, one element. */
  trigger: ReactElement;
  className: string;
  /** What it is called for a screen reader. Default: as its button. */
  label?: string;
  align?: "start" | "end";
  /** The room it keeps to the edges of the window. */
  collisionPadding?: number;
  /** It is closed. `true`: the focus is where it belongs, else its button has it. */
  onClosed?: () => boolean;
  /** For now the button does something else. It stays the same element, and keeps the focus. */
  off?: boolean;
  /** The items, of Radix's `DropdownMenu`. */
  children: ReactNode;
}

/**
 * A menu below its button. Nothing but the button is rendered before the first opening: a table
 * has a menu for each column and each row. A press outside closes this menu and nothing around it.
 */
export function AsMenu(props: AsMenuProps) {
  const { onOpenChange, trigger, className, align, off, label, onClosed, children } = props;
  const open = props.open && !off;
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const id = useId();
  const contentId = `${id}-menu`;
  const button = useRef<HTMLElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const openedByKey = useRef(false);
  const pressedOutside = useRef(false);
  const isInside = (target: EventTarget | null) =>
    [button, content].some((part) => part.current?.contains(target as Node));
  useAsOutsidePress(open, isInside, () => {
    pressedOutside.current = true;
    onOpenChange(false);
  });
  const isStale = props.open && off;
  useEffect(() => {
    if (isStale) onOpenChange(false);
  });
  function show(byKey: boolean) {
    openedByKey.current = byKey;
    pressedOutside.current = false;
    onOpenChange(true);
  }

  return (
    <>
      <Slot.Root
        ref={button}
        {...(!off &&
          ({
            id,
            type: "button",
            "aria-haspopup": "menu",
            "aria-expanded": open,
            "aria-controls": open ? contentId : undefined,
            onClick(event) {
              if (event.ctrlKey) return;
              if (open) onOpenChange(false);
              // Enter and Space click a button too, without a pointer.
              else show(event.detail === 0);
            },
            onKeyDown(event) {
              if (event.key !== "ArrowDown" || open || event.defaultPrevented) return;
              event.preventDefault();
              show(true);
            },
          } satisfies ComponentPropsWithoutRef<"button">))}
        data-state={off ? undefined : open ? "open" : "closed"}
      >
        {trigger}
      </Slot.Root>
      {mounted && (
        <DropdownMenu.Root
          modal={false}
          open={open}
          onOpenChange={(next) => next || onOpenChange(false)}
        >
          <DropdownMenu.Trigger asChild>
            <Stand target={button} />
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              ref={content}
              id={contentId}
              aria-labelledby={label ? undefined : id}
              aria-label={label}
              className={className}
              sideOffset={4}
              align={align}
              collisionPadding={props.collisionPadding}
              onInteractOutside={(event) => {
                if (isInside(event.target)) event.preventDefault();
              }}
              onCloseAutoFocus={(event) => {
                event.preventDefault();
                if (onClosed?.()) return;
                // Not when an entry opened something that has it by now.
                if (!pressedOutside.current && hasNoFocus()) button.current?.focus();
              }}
              // Radix marks the first item only when it was there for the key that opened it.
              {...{
                onOpenAutoFocus(event: Event) {
                  if (!openedByKey.current) return;
                  const first = content.current?.querySelector<HTMLElement>(
                    '[role^="menuitem"]:not([data-disabled])',
                  );
                  if (!first) return;
                  event.preventDefault();
                  first.focus({ preventScroll: true });
                },
              }}
            >
              {children}
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </>
  );
}

/** Stands for the button where Radix wants to render one: the menu is placed below `target`. */
function Stand({ target, ref }: { target: RefObject<HTMLElement | null>; ref?: Ref<HTMLElement> }) {
  useLayoutEffect(() => {
    if (typeof ref !== "function") return undefined;
    const forget = ref(target.current);
    return typeof forget === "function" ? forget : () => void ref(null);
  }, [ref, target]);
  return null;
}
