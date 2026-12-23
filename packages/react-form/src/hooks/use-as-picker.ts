import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type AriaRole,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import { moveInList } from "@atscript/ui";
import { isComposing } from "./composing";
import { useLatest } from "./use-latest";

export interface UseAsPickerOptions<T> {
  /** The options shown, in order. They may arrive late, or change while the user types. */
  items: readonly T[];
  getKey: (item: T) => string;
  isSelected: (item: T) => boolean;
  /** An option was clicked, or Enter pressed on the one the user marked. */
  onPick: (item: T) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Several options can be picked: the list stays open. */
  multiple?: boolean | undefined;
  /** The options are not those of the typed text yet, as a search is due or runs: Enter picks none. */
  pending?: boolean | undefined;
  /** Enter was pressed in the open list and picked nothing: none is marked, or they are `pending`. */
  onEnter?: (() => void) | undefined;
}

export interface UseAsPickerReturn<T> {
  /** Marks the first option again, for when the text searched for changed. */
  markFirst: () => void;
  /** Marks the selected option, or none, as an opened list does: for when the value was cleared. */
  markSelected: () => void;
  /** For the text input. The focus stays there while the list is open. */
  inputProps: {
    role: AriaRole;
    autoComplete: "off";
    "aria-autocomplete": "list";
    "aria-expanded": boolean;
    "aria-controls": string | undefined;
    "aria-activedescendant": string | undefined;
    onKeyDown: (event: KeyboardEvent) => void;
  };
  /** For the element with the options, which is the one that scrolls. */
  listProps: {
    ref: RefObject<HTMLDivElement | null>;
    id: string;
    role: AriaRole;
    tabIndex: -1;
    "aria-multiselectable": true | undefined;
  };
  getOptionProps: (item: T, index: number) => AsPickerOptionProps;
}

export interface AsPickerOptionProps {
  id: string;
  role: AriaRole;
  "aria-selected": boolean;
  "data-state": "checked" | "unchecked";
  /** Set on the marked option, the one Enter picks. */
  "data-highlighted": "" | undefined;
  onPointerDown: (event: PointerEvent) => void;
  onPointerMove: () => void;
  onClick: () => void;
}

/** The option marked: by its key, or where the marking starts. */
type Mark = { key: string } | "selected" | "first";

/**
 * The keyboard and the ARIA of a text input with a list of options below it (a combobox),
 * without markup. The arrows open the list and move the mark in it, Home and End go to its ends,
 * Enter picks the marked option. An open list marks the selected option; when there is none it
 * marks no option, with `multiple` the first. Until the user types or moves the mark, Enter
 * changes nothing in a list of one value: it closes the one that marks the selected option. While
 * the list is open, Enter never submits the form.
 *
 * What it does not do: filter the options, place the list and close it on a press outside. Our
 * pickers use a Radix popover for the last two.
 */
export function useAsPicker<T>(options: UseAsPickerOptions<T>): UseAsPickerReturn<T> {
  const { items, getKey, isSelected, onPick, open, onOpenChange, multiple, pending } = options;
  const id = useId();
  const listId = `${id}-list`;
  const list = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<Mark>("selected");
  const [wasOpen, setWasOpen] = useState(open);
  if (wasOpen !== open) {
    setWasOpen(open);
    setMark("selected");
  }

  // Found while rendering, so options that arrive late need nothing else.
  let marked = -1;
  if (open && items.length > 0) {
    if (typeof mark === "object") marked = items.findIndex((item) => getKey(item) === mark.key);
    else if (mark === "selected") marked = items.findIndex(isSelected);
    // Of one value, the first is no choice yet: Enter would write it over the value.
    if (mark !== "selected" || multiple) marked = Math.max(marked, 0);
  }
  const optionId = (index: number) => `${id}-${index}`;

  function moveTo(index: number) {
    setMark({ key: getKey(items[index]!) });
    scrollTo(list.current, index);
  }

  // An opened list shows its selected option.
  const listed = open && items.length > 0;
  const latestMarked = useLatest(marked);
  useLayoutEffect(() => {
    if (listed) scrollTo(list.current, latestMarked.current);
  }, [listed, latestMarked]);

  function onKeyDown(event: KeyboardEvent) {
    if (event.defaultPrevented || isComposing(event)) return;
    if (event.key === "Enter") {
      // With the list closed Enter submits the form.
      if (!open) return;
      event.preventDefault();
      if (pending || marked < 0) {
        options.onEnter?.();
        return;
      }
      if (multiple || mark !== "selected") onPick(items[marked]!);
      if (!multiple) onOpenChange(false);
      return;
    }
    const arrow = event.key === "ArrowDown" || event.key === "ArrowUp";
    if (!open) {
      // Home and End move the caret then.
      if (!arrow) return;
      event.preventDefault();
      onOpenChange(true);
      return;
    }
    const to = moveInList(event.key, marked, items.length);
    if (to === undefined) return;
    event.preventDefault();
    moveTo(to);
  }

  return {
    markFirst: () => setMark("first"),
    markSelected: () => setMark("selected"),
    inputProps: {
      role: "combobox",
      autoComplete: "off",
      "aria-autocomplete": "list",
      "aria-expanded": open,
      "aria-controls": open ? listId : undefined,
      "aria-activedescendant": marked >= 0 ? optionId(marked) : undefined,
      onKeyDown,
    },
    listProps: {
      ref: list,
      id: listId,
      role: "listbox",
      // Chromium makes a scrolling element a tab stop: Tab would go to the list.
      tabIndex: -1,
      "aria-multiselectable": multiple || undefined,
    },
    getOptionProps(item, index) {
      const selected = isSelected(item);
      return {
        id: optionId(index),
        role: "option",
        "aria-selected": selected,
        "data-state": selected ? "checked" : "unchecked",
        "data-highlighted": index === marked ? "" : undefined,
        // The input keeps the focus. `mousedown` would take it, and this cancels it.
        onPointerDown: (event) => event.preventDefault(),
        onPointerMove: () => {
          if (index !== marked) setMark({ key: getKey(item) });
        },
        onClick() {
          setMark({ key: getKey(item) });
          onPick(item);
          if (!multiple) onOpenChange(false);
        },
      };
    },
  };
}

/** Scrolls the list, and nothing around it, until the option shows. */
function scrollTo(list: HTMLElement | null, index: number): void {
  const option = list?.querySelectorAll<HTMLElement>("[role=option]")[index];
  if (!list || !option) return;
  const box = list.getBoundingClientRect();
  const row = option.getBoundingClientRect();
  if (row.top < box.top) list.scrollTop -= box.top - row.top;
  else if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
}
