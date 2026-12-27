import { createContext, useContext, useState, type ReactElement, type ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import { useAsLocale } from "@atscript/react-form/locale";
import { cx } from "../../class-names";
import { AsMenu } from "./as-menu";

/** Takes what an item does once its menu is closed. */
const Later = createContext<(act: () => void) => void>(() => {});

/** What waits for the menu to close. */
function createLater() {
  let next: (() => void) | undefined;
  return {
    put(this: void, act: () => void) {
      next = act;
    },
    /** Says whether there was something. */
    run(this: void): boolean {
      const act = next;
      next = undefined;
      act?.();
      return !!act;
    },
  };
}

export interface GroupingMenuProps {
  /** What it is called for a screen reader. */
  label: string;
  /** The button that opens it, one element. */
  button: ReactElement;
  /** It is about to open. */
  onOpen?: () => void;
  /** Its items: `GroupingMenuItem`, `ChoiceItems`, `GroupingMenuSeparator`. */
  children: ReactNode;
}

/**
 * A menu of a table with totals. It opens at a click, not at the press: that may still become a
 * drag, a swipe or a long tap.
 */
export function GroupingMenu({ label, button, onOpen, children }: GroupingMenuProps) {
  const [isOpen, setOpen] = useState(false);
  const [later] = useState(createLater);
  return (
    <AsMenu
      open={isOpen}
      onOpenChange={(next) => {
        if (next) onOpen?.();
        setOpen(next);
      }}
      onClosed={later.run}
      label={label}
      className="as-grouping-menu"
      align="start"
      collisionPadding={8}
      trigger={button}
    >
      <Later value={later.put}>{children}</Later>
    </AsMenu>
  );
}

export interface GroupingMenuItemProps {
  label: string;
  /** Belongs to the label, in a second colour: the period of a field. */
  detail?: string | undefined;
  /** Such as `i-as-close`. */
  icon?: string;
  /** One of several to choose from: whether it is the chosen one. */
  checked?: boolean;
  disabled?: boolean | undefined;
  /** Why it is not available: a few words beside it. */
  note?: string | undefined;
  /** The same as a sentence below it. */
  reason?: string | undefined;
  /** The id of that sentence. */
  reasonId?: string;
  /** The id of a sentence below another item. */
  describedBy?: string | undefined;
  onSelect: () => void;
  /** `stay`: the menu stays open. `later`: once it is closed, and `onSelect` places the focus. */
  when?: "stay" | "later";
}

/**
 * An item of `GroupingMenu`. One that is not available can still be reached with the arrow keys, so
 * that a screen reader says it and why; a press does nothing then.
 */
export function GroupingMenuItem(props: GroupingMenuItemProps) {
  const { label, detail, icon, checked, disabled, note, onSelect, when } = props;
  const { reason, reasonId, describedBy } = props;
  const later = useContext(Later);
  const isRadio = checked !== undefined;
  return (
    <DropdownMenu.Item
      className="as-column-menu-item"
      textValue={label}
      role={isRadio ? "menuitemradio" : "menuitem"}
      aria-checked={checked}
      // Not `disabled`: Radix leaves those out.
      aria-disabled={disabled || undefined}
      aria-describedby={describedBy}
      onSelect={(event) => {
        if (disabled || when === "stay") event.preventDefault();
        if (disabled) return;
        if (when === "later") later(onSelect);
        else onSelect();
      }}
    >
      {isRadio ? (
        <span className="as-column-menu-item-check i-as-check" aria-hidden="true" />
      ) : (
        <span className={cx("as-column-menu-item-icon", icon)} aria-hidden="true" />
      )}
      <span className="as-column-menu-item-label">
        {label}
        {detail && <span className="as-column-menu-item-detail">{`\u00a0${detail}`}</span>}
        {reason && (
          <span id={reasonId} className="as-column-menu-item-reason">
            {reason}
          </span>
        )}
      </span>
      {note && <span className="as-column-menu-item-note">{note}</span>}
    </DropdownMenu.Item>
  );
}

export interface ChoiceItemsProps<V extends string> {
  /** `taken`: another column has it. */
  choices: readonly { value: V; label: string; taken?: boolean }[];
  chosen: V | undefined;
  onSelect: (value: V) => void;
}

/** The functions of a total or the periods of a level, as items of `GroupingMenu`. */
export function ChoiceItems<V extends string>(props: ChoiceItemsProps<V>) {
  const { choices, chosen, onSelect } = props;
  const { t } = useAsLocale();
  return choices.map(({ value, label, taken }) => (
    <GroupingMenuItem
      key={value}
      label={label}
      checked={value === chosen}
      disabled={taken}
      note={taken ? t("UI_GROUP_FN_TAKEN") : undefined}
      onSelect={() => onSelect(value)}
    />
  ));
}

export const GroupingMenuSeparator = () => (
  <DropdownMenu.Separator className="as-column-menu-separator" />
);
