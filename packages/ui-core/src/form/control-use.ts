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
