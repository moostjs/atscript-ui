import { describe, expect, it, vi } from "vitest";
import type { TTableActionInfo } from "./action-types";
import { createMenuItemGestures } from "./menu-item-gestures";

/** Node has `Event`, but no `MouseEvent`. */
function mouse(type: string, init: MouseEventInit = {}): MouseEvent {
  const { cancelable, button = 0, ctrlKey, metaKey, shiftKey, altKey } = init;
  return Object.assign(new Event(type, { cancelable }), {
    button,
    ctrlKey: !!ctrlKey,
    metaKey: !!metaKey,
    shiftKey: !!shiftKey,
    altKey: !!altKey,
  }) as MouseEvent;
}

function setup(over: Partial<TTableActionInfo> = {}, href?: string) {
  const action: TTableActionInfo = {
    name: "open",
    label: "Open",
    level: "row",
    processor: "navigate",
    value: "/x/$1",
    ...over,
  };
  const onSelect = vi.fn();
  const onNewTab = vi.fn();
  const item = createMenuItemGestures({
    action: () => action,
    href: () => href,
    onSelect,
    onNewTab,
  });
  /** What a menu does on a press: pointerdown, its own select event, then the click. */
  const press = (init: MouseEventInit = {}) => {
    item.onPointerdown(mouse("pointerdown", init) as PointerEvent);
    const select = new Event("select", { cancelable: true });
    item.onSelect(select);
    const click = mouse("click", { cancelable: true, ...init });
    item.onClick(click);
    return { closes: !select.defaultPrevented, followsLink: !click.defaultPrevented };
  };
  return { item, press, onSelect, onNewTab };
}

describe("createMenuItemGestures", () => {
  it("a link: a plain click runs the action, any other is the browser's", () => {
    const { press, onSelect, onNewTab } = setup({}, "/x/1");
    expect(press()).toEqual({ closes: true, followsLink: false });
    expect(onSelect).toHaveBeenCalledTimes(1);
    for (const init of [{ metaKey: true }, { shiftKey: true }, { ctrlKey: true }]) {
      expect(press(init)).toEqual({ closes: true, followsLink: true });
    }
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onNewTab).not.toHaveBeenCalled();
  });

  it("a key after a modified click runs the action", () => {
    const { item, press, onSelect } = setup({}, "/x/1");
    press({ metaKey: true });
    item.onSelect(new Event("select"));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("a link with a question asks before a new tab", () => {
    const { item, press, onSelect, onNewTab } = setup({ promptText: "Sure?" }, "/x/1");
    press({ metaKey: true });
    const middle = mouse("auxclick", { button: 1, cancelable: true });
    item.onAuxclick(middle);
    expect(middle.defaultPrevented).toBe(true);
    expect(onNewTab).toHaveBeenCalledTimes(2);
    expect(onSelect).not.toHaveBeenCalled();
    press();
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("an action without a link runs on any click", () => {
    const { press, onSelect, onNewTab } = setup({ processor: "backend" });
    press({ metaKey: true });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onNewTab).not.toHaveBeenCalled();
  });

  it("a disabled action keeps the menu open and runs nothing", () => {
    const { press, onSelect } = setup({ disabledReason: "Closed" });
    expect(press().closes).toBe(false);
    expect(onSelect).not.toHaveBeenCalled();
  });
});
