import { useId, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Slot } from "radix-ui";
import { cx } from "../../class-names";
import type { AsLevelList, AsTotalList } from "../../hooks";
import { AsPopover } from "./as-popover";

export interface GroupingPanelProps {
  label: string;
  /** What it changes; its search is empty again when it closes. */
  list: AsLevelList | AsTotalList;
  /** It has only what can be added. */
  isAdd?: boolean;
  /** The button that opens it, one element. */
  button: ReactElement;
  children: ReactNode | ((close: () => void) => ReactNode);
}

/** The menus of its rows lie above it: a press there is none beside it. */
const isInMenu = (target: Element) => !!target.closest(".as-grouping-menu");

/** What opens at the bar of a table with totals: a list, or a part of it, which works at once. */
export function GroupingPanel({ label, list, isAdd, button, children }: GroupingPanelProps) {
  const [isOpen, setOpen] = useState(false);
  const trigger = useRef<HTMLElement>(null);
  const id = useId();
  function close() {
    setOpen(false);
    list.set({ search: "" });
  }
  return (
    <>
      <Slot.Root
        ref={trigger}
        {...{ type: "button" }}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-controls={isOpen ? id : undefined}
        data-state={isOpen ? "open" : "closed"}
        onClick={() => (isOpen ? close() : setOpen(true))}
      >
        {button}
      </Slot.Root>
      <AsPopover
        open={isOpen}
        onClose={close}
        button={trigger}
        id={id}
        className={cx("as-grouping-panel", isAdd && "as-grouping-panel-add")}
        label={label}
        align="start"
        isOwn={isInMenu}
        // Not the search: a phone would open its keyboard.
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLElement).focus({ preventScroll: true });
        }}
      >
        {typeof children === "function" ? children(close) : children}
      </AsPopover>
    </>
  );
}
