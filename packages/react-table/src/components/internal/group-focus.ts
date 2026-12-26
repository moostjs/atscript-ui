import { hasNoFocus } from "./as-popover";

/** The key of the header above the groups. */
export const HEADER = "";

/** The buttons of the groups on the page, to give one the focus that is still being loaded. */
export function createGroupFocus() {
  const buttons = new Map<string, HTMLElement>();
  let wanted: { key: string; from: Element | null } | undefined;
  const buttonOf = (key: string | undefined) => (key === undefined ? undefined : buttons.get(key));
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
    /**
     * After a dialog. `isGone`: its group is not there any more, and `key` is that of the next best
     * one; without it the header of the groups, which is always there. Gives whether it has it.
     */
    giveBack(key: string | undefined, isGone: boolean): boolean {
      const button = buttonOf(key) ?? (isGone ? buttonOf(HEADER) : undefined);
      button?.focus();
      return !!button;
    },
    /** `from`: what had the focus when the groups were asked for. */
    focus(key: string | undefined, from: Element | null): void {
      const button = buttonOf(key);
      if (button) give(button, from);
      else wanted = key === undefined ? undefined : { key, from };
    },
  };
}

export type GroupFocus = ReturnType<typeof createGroupFocus>;
