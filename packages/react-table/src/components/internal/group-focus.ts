import { hasNoFocus } from "./as-popover";

/** The buttons of the groups on the page, to give one the focus that is still being loaded. */
export function createGroupFocus() {
  const buttons = new Map<string, HTMLElement>();
  let wanted: { key: string; from: Element | null } | undefined;
  function give(button: HTMLElement, from: Element | null) {
    wanted = undefined;
    // Not when the user has gone on meanwhile.
    if (hasNoFocus() || document.activeElement === from) button.focus();
  }
  return {
    register(key: string, button: HTMLElement | null): void {
      if (button) buttons.set(key, button);
      else buttons.delete(key);
      if (button && wanted?.key === key) give(button, wanted.from);
    },
    buttonOf: (key: string) => buttons.get(key),
    /** `from`: what had the focus when the groups were asked for. */
    focus(key: string | undefined, from: Element | null): void {
      const button = key === undefined ? undefined : buttons.get(key);
      if (button) give(button, from);
      else wanted = key === undefined ? undefined : { key, from };
    },
  };
}

export type GroupFocus = ReturnType<typeof createGroupFocus>;
