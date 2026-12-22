import { isActionDisabled, isLinkTrigger, isModClick, isPlainLeftClick } from "./intent-scope";
import type { TTableActionInfo } from "./action-types";

export interface MenuItemGesturesOptions {
  action: () => TTableActionInfo;
  /** The action's link (`state.actions.href`). */
  href: () => string | undefined;
  /** Run the action. */
  onSelect: (event: Event) => void;
  /** Confirm, then open the link in a new tab. */
  onNewTab: () => void;
}

/**
 * How an action in a menu reacts to the pointer and the keyboard. An action with a link and no
 * question to ask is an `<a href>`: a plain click or a key runs the action, any other click is
 * the browser's own (a new tab or window). With a question, a cmd / ctrl or middle click asks and
 * then opens a new tab.
 *
 * A disabled action keeps the menu open and runs nothing. It is not the menu's own `disabled`,
 * which arrow keys skip: a keyboard user would never hear why it is unavailable.
 */
export function createMenuItemGestures(opts: MenuItemGesturesOptions) {
  const isLink = () => isLinkTrigger(opts.action(), opts.href());

  // A menu's `select` event carries no modifier keys and can come before the click, so they are
  // read from the `pointerdown` before both. A key press has none.
  let pointer: { plain: boolean; newTab: boolean } | null = null;

  return {
    onPointerdown(event: PointerEvent) {
      const { button, ctrlKey, metaKey, shiftKey, altKey } = event;
      pointer = {
        plain: button === 0 && !ctrlKey && !metaKey && !shiftKey && !altKey,
        newTab: isModClick(event),
      };
    },
    onClick(event: MouseEvent) {
      if (isLink() && isPlainLeftClick(event)) event.preventDefault();
    },
    /** The menu's own select event; cancelling it keeps the menu open. */
    onSelect(event: Event) {
      const pressed = pointer;
      pointer = null;
      if (isActionDisabled(opts.action())) {
        event.preventDefault();
        return;
      }
      if (pressed && opts.href() !== undefined) {
        // The browser follows the link; the menu closes.
        if (isLink() && !pressed.plain) return;
        if (!isLink() && pressed.newTab) {
          opts.onNewTab();
          return;
        }
      }
      opts.onSelect(event);
    },
    onAuxclick(event: MouseEvent) {
      if (event.button !== 1 || opts.href() === undefined || isLink()) return;
      event.preventDefault();
      opts.onNewTab();
    },
  };
}
