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
  onFocusin: () => void;
  onFocusout: (event: FocusLeave) => void;
  onMousedown: () => void;
  onChange: (event: Pick<Event, "target">) => void;
}

/**
 * Tells when the user has left a group of inputs that make one value, such as checkboxes
 * (`onLeave`): once, not at each input. A press on a label inside does not leave it, though the
 * browser takes the focus away until the button of the mouse is released.
 */
export function createGroupUse(onLeave: () => void): GroupUse {
  let used = false;
  let focused = false;
  let presses: AbortController | undefined;
  function check() {
    if (!used || focused || presses) return;
    used = false;
    onLeave();
  }
  return {
    onFocusin() {
      used = focused = true;
    },
    onFocusout(event) {
      focused = staysWithin(event);
      check();
    },
    onMousedown() {
      presses?.abort();
      const press = (presses = new AbortController());
      // The label focuses its input in the click that follows.
      const released = () =>
        setTimeout(() => {
          if (presses !== press) return;
          press.abort();
          presses = undefined;
          check();
        });
      for (const type of ["mouseup", "dragend"]) {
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
    },
  };
}
