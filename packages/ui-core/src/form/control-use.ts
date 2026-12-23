import type { Unit } from "../reactivity";
import { staysWithin, type FocusLeave } from "./field-shell";

/** Tells when the user has left a control made of an input and a list or chips. */
export interface ControlUse {
  onInputFocus: () => void;
  onInputBlur: () => void;
  /** The list opened or closed. */
  onListOpen: (open: boolean) => void;
  /** The value changed by a press: of a chip's "×", of a button in the list. */
  onEdited: () => void;
}

/**
 * The control is left (`onLeave`) once neither its input nor its list is in use. Not on the
 * input's blur alone: a press in the list may take its focus, and a chip's "×" is pressed
 * without any.
 */
export function createControlUse(onLeave: () => void): ControlUse {
  let focused = false;
  let listOpen = false;
  function check() {
    if (!focused && !listOpen) onLeave();
  }
  return {
    onInputFocus() {
      focused = true;
    },
    onInputBlur() {
      focused = false;
      check();
    },
    onListOpen(open) {
      if (open === listOpen) return;
      listOpen = open;
      check();
    },
    onEdited: check,
  };
}

/** The handlers for the element around the inputs of a group; they take native events. */
export interface GroupUse extends Unit {
  onFocusin: (event: Pick<Event, "target">) => void;
  onFocusout: (event: FocusLeave & Pick<Event, "target">) => void;
  onMousedown: (event: Pick<MouseEvent, "button">) => void;
  onChange: (event: Pick<Event, "target">) => void;
}

/**
 * Tells when the user has left a group of inputs that make one value, such as checkboxes
 * (`onLeave`): once, not at each input. Also when the window loses the focus; coming back to the
 * same input and leaving it without a change is not told again. A press on a label inside does not
 * leave the group, though the browser takes the focus away until the mouse button is released.
 */
export function createGroupUse(onLeave: () => void): GroupUse {
  let used = false;
  let focused = false;
  /** The input that had the focus as the window lost it. */
  let away: EventTarget | null = null;
  let presses: AbortController | undefined;
  function check() {
    if (!used || focused || presses) return;
    used = false;
    onLeave();
  }
  return {
    onFocusin({ target }) {
      if (!focused && target !== away) used = true;
      focused = true;
      away = null;
    },
    onFocusout(event) {
      focused = (event.currentTarget as Node).contains(event.relatedTarget as Node | null);
      away = !focused && staysWithin(event) ? event.target : null;
      check();
    },
    onMousedown({ button }) {
      if (button !== 0) return;
      presses?.abort();
      const press = (presses = new AbortController());
      function released(event: Event) {
        // Of the window, not of an element in it.
        if (event.type === "blur" && event.target instanceof Node) return;
        if (event.type.startsWith("mouse") && (event as MouseEvent).buttons & 1) return;
        // The label focuses its input in the click that follows.
        setTimeout(() => {
          if (presses !== press) return;
          press.abort();
          presses = undefined;
          check();
        });
      }
      for (const type of RELEASES) {
        window.addEventListener(type, released, { capture: true, signal: press.signal });
      }
    },
    // Safari does not focus a checkbox that is clicked: it could not be left either.
    onChange({ target }) {
      used = true;
      if (!focused) (target as HTMLElement).focus();
    },
    start: () => () => {
      presses?.abort();
      presses = undefined;
      used = focused = false;
      away = null;
    },
  };
}

/**
 * What ends a press. The `mouseup` can go missing: to a menu, a drag or another window. The next
 * move of the mouse then comes without its button.
 */
const RELEASES = ["mouseup", "mousemove", "contextmenu", "dragend", "blur"];
