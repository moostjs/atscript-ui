import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import {
  createBusyFocus,
  createDropdown,
  focusFirstAfter,
  focusNewFocusableAfter,
  openingSection,
  rememberFocus,
} from "@atscript/ui-core/form";
import { useMaybeFormContext } from "./context";
import { useAsOutsidePress } from "./use-as-outside-press";
import { useTracked, useUnit } from "./use-tracked";

/**
 * Keeps the keyboard focus in an element while it is locked (`inert`, disabled controls): the
 * element that had it gets it back afterwards, else the first field, an invalid one first.
 */
export function useAsBusyFocus(root: RefObject<HTMLElement | null>, busy: boolean): void {
  useUnit(
    (live) =>
      createBusyFocus(
        () => root.current,
        () => live.busy,
      ),
    { busy },
  );
}

/**
 * For a dialog of a library: it returns the focus, as `onCloseAutoFocus` of a Radix dialog, to what
 * had it as `open` became `true`. An entry of a menu is gone by then: the menu's button gets it,
 * where the library itself would leave the focus on the page.
 *
 * ```tsx
 * const onCloseAutoFocus = useAsFocusReturn(open);
 * return <Dialog.Content onCloseAutoFocus={onCloseAutoFocus}>…</Dialog.Content>;
 * ```
 *
 * Nothing had it, as after a click on a button in Safari: it leaves the event to the library.
 */
export function useAsFocusReturn(open: boolean): (event?: Event) => void {
  // Read while it renders: once it has, the menu is gone and the dialog may have the focus.
  const [last, setLast] = useState<{ open: boolean; giveBack?: () => void }>({ open: false });
  if (open !== last.open) setLast({ open, giveBack: open ? focusNow() : last.giveBack });
  const { giveBack } = last;
  return useCallback(
    (event) => {
      if (!giveBack) return;
      event?.preventDefault();
      giveBack();
    },
    [giveBack],
  );
}

const focusNow = () =>
  typeof document === "undefined" || document.activeElement === document.body
    ? undefined
    : rememberFocus();

export interface UseAsFocusFirstAfterReturn<E extends HTMLElement> {
  /** For the element whose fields get the focus. It may be another one after the action. */
  rootRef: RefObject<E | null>;
  /** Runs `action`, then focuses the first input. */
  runAndFocus: (action: () => void, renders?: number) => void;
  /** Runs `action`, then focuses the first input that was not there before. */
  runAndFocusNew: (action: () => void, renders?: number) => void;
}

/**
 * For a button that brings in fields ("Add address"): the user goes on typing in the first of
 * them. An Enter held down on the button does nothing more until it is released, else it would
 * submit the form from that field.
 *
 * `renders`: how many renders later the fields are there; 1 unless the action has effects that
 * bring them in, such as a section that opens.
 */
export function useAsFocusFirstAfter<
  E extends HTMLElement = HTMLElement,
>(): UseAsFocusFirstAfterReturn<E> {
  const rootRef = useRef<E>(null);
  const runAndFocus = useCallback((action: () => void, renders = 1) => {
    void focusFirstAfter(action, () => rootRef.current, renders);
  }, []);
  const runAndFocusNew = useCallback((action: () => void, renders = 1) => {
    void focusNewFocusableAfter(action, () => rootRef.current, renders);
  }, []);
  return { rootRef, runAndFocus, runAndFocusNew };
}

export interface UseAsOptionalAddFlowOptions {
  /** Where the object, array, tuple or union is in the form's data. */
  path: string;
}

export interface UseAsOptionalAddFlowReturn {
  /** `action` that also opens the section, for `runAndFocus`. */
  openingSection: (action: () => void) => () => void;
}

/**
 * For the "Add …" button of an object, an array, a tuple or a union: `openingSection(action)` is
 * `action` that also opens the section at `path`, so that its fields are there to focus.
 */
export function useAsOptionalAddFlow({
  path,
}: UseAsOptionalAddFlowOptions): UseAsOptionalAddFlowReturn {
  const sections = useMaybeFormContext()?.form.sections;
  return useMemo(
    () => ({
      openingSection: (action) => openingSection(sections, { path: () => path }, action),
    }),
    [sections, path],
  );
}

export interface UseAsDropdownOptions {
  /** Closes the menu, and keeps it closed. */
  locked?: boolean | undefined;
}

export interface UseAsDropdownReturn<E extends HTMLElement> {
  /** For the element around the button and its menu. */
  ref: RefObject<E | null>;
  isOpen: boolean;
  toggle: () => void;
  close: () => void;
  /** Runs `callback` and closes. */
  select: (callback: () => void) => void;
}

const asCoreRef = <T>(ref: RefObject<T>) => ({
  get value() {
    return ref.current;
  },
});

/**
 * A menu below a button: a press outside or Escape closes it, and nothing around it. While
 * `locked` it is closed.
 */
export function useAsDropdown<E extends HTMLElement = HTMLElement>({
  locked = false,
}: UseAsDropdownOptions = {}): UseAsDropdownReturn<E> {
  const container = useRef<E>(null);
  const dropdown = useUnit((live) => createDropdown(asCoreRef(container), () => live.locked), {
    locked,
  });
  const { toggle, close, select } = dropdown;
  const isOpen = useTracked(dropdown.isOpen);
  useAsOutsidePress(isOpen, (target) => !!container.current?.contains(target as Node), close);
  return { ref: container, isOpen, toggle, close, select };
}
