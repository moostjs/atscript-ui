import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref, shallowRef } from "vue";
import { listenersOn } from "../__tests__/listeners";
import { createControlUse, createGroupUse } from "./control-use";
import { createDropdown } from "./dropdown";
import { createEditingHold, createFieldShell, type FieldShellProps } from "./field-shell";
import {
  clearKeepingFocus,
  createBusyFocus,
  focusFirstAfter,
  focusFirstField,
  focusNewFocusableAfter,
  focusQuietly,
  ignoreEnterUntilReleased,
  keepTabInDialog,
  isQuietFocus,
  pressKeepingFocus,
  rememberFocus,
  removeRowKeepingFocus,
} from "./focus";
import { createSection } from "./section";
import { createNestedSectionsStore } from "./sections-store";

afterEach(() => {
  vi.restoreAllMocks();
  document.body.innerHTML = "";
});

function render(html: string): HTMLElement {
  const el = document.createElement("div");
  el.innerHTML = html;
  document.body.append(el);
  return el;
}

describe("createDropdown", () => {
  it("Escape and a press outside close it; it listens only while open and started", async () => {
    const listeners = listenersOn(document, window);
    const el = render("<button></button><i></i>");
    const menu = createDropdown(shallowRef(el));
    menu.toggle();
    await nextTick();
    expect(listeners.size).toBe(0);
    menu.start()();
    expect(listeners.size).toBe(0);
    const stop = menu.start();
    expect(listeners.size).toBe(2);
    el.querySelector("i")!.click();
    expect(menu.isOpen.value).toBe(true);
    // A dialog around it listens on the document, since before the menu opened.
    const around = vi.fn();
    document.addEventListener("keydown", around, true);
    el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    document.removeEventListener("keydown", around, true);
    await nextTick();
    expect(around).not.toHaveBeenCalled();
    expect([menu.isOpen.value, listeners.size]).toEqual([false, 0]);
    expect(document.activeElement).toBe(el.querySelector("button"));
    menu.toggle();
    await nextTick();
    document.body.click();
    await nextTick();
    expect([menu.isOpen.value, listeners.size]).toEqual([false, 0]);
    stop();
  });
});

describe("a dropdown that locks", () => {
  it("closes its menu, and opens it no more", () => {
    const locked = ref(false);
    const menu = createDropdown(shallowRef(render("<button></button>")), () => locked.value);
    const stop = menu.start();
    menu.toggle();
    locked.value = true;
    expect(menu.isOpen.value).toBe(false);
    menu.toggle();
    expect(menu.isOpen.value).toBe(false);
    locked.value = false;
    expect(menu.isOpen.value).toBe(false);
    stop();
  });
});

describe("createControlUse", () => {
  it("is left once neither its input nor its list is in use, and after an edit by a press", () => {
    const left = vi.fn();
    const use = createControlUse(left);
    use.onInputFocus();
    use.onListOpen(true);
    // a press in the list takes the input's focus
    use.onInputBlur();
    use.onEdited();
    expect(left).not.toHaveBeenCalled();
    use.onListOpen(false);
    use.onListOpen(false);
    expect(left).toHaveBeenCalledTimes(1);
    use.onEdited();
    expect(left).toHaveBeenCalledTimes(2);
    use.onInputFocus();
    use.onEdited();
    use.onInputBlur();
    expect(left).toHaveBeenCalledTimes(3);
  });
});

describe("createGroupUse", () => {
  function group() {
    const el = render(
      "<div><label>A<input type=checkbox></label><label>B<input type=checkbox></label></div><input>",
    );
    const left = vi.fn();
    const use = createGroupUse(left);
    const inside = el.firstElementChild!;
    inside.addEventListener("focusin", use.onFocusin);
    inside.addEventListener("focusout", (event) => use.onFocusout(event as FocusEvent));
    inside.addEventListener("mousedown", (event) => use.onMousedown(event as MouseEvent));
    inside.addEventListener("change", use.onChange);
    const [a, b, outside] = el.querySelectorAll("input");
    return { use, left, a: a!, b: b!, outside: outside! };
  }
  const press = (el: Element) => el.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
  const release = async (el: Element) => {
    el.dispatchEvent(new MouseEvent("mouseup", { bubbles: true }));
    await new Promise((resolve) => setTimeout(resolve));
  };

  // WHY: a group of checkboxes reported a change, and validated, at every checkbox passed by.
  it("is left once, with the last of its inputs", () => {
    const { left, a, b, outside } = group();
    a.focus();
    b.focus();
    a.focus();
    expect(left).not.toHaveBeenCalled();
    outside.focus();
    expect(left).toHaveBeenCalledTimes(1);
  });

  it("is not left by a press on a label, which takes the focus away for a moment", async () => {
    const { left, a, b } = group();
    a.focus();
    press(b.parentElement!);
    a.blur();
    expect(left).not.toHaveBeenCalled();
    b.focus();
    await release(b);
    expect(left).not.toHaveBeenCalled();
    press(b.parentElement!);
    b.blur();
    await release(b);
    expect(left).toHaveBeenCalledTimes(1);
  });

  it("is not left by a press alone, without an input in use", async () => {
    const { left, a } = group();
    press(a.parentElement!);
    await release(a);
    expect(left).not.toHaveBeenCalled();
  });

  // WHY: Safari does not focus a clicked checkbox, and the change was never reported.
  it("a changed input gets the focus, so that it can be left", () => {
    const { left, a, outside } = group();
    a.dispatchEvent(new Event("change", { bubbles: true }));
    expect(document.activeElement).toBe(a);
    outside.focus();
    expect(left).toHaveBeenCalledTimes(1);
  });

  /** The window loses the focus, which its document keeps for when it comes back. */
  function leaveWindow(from: Element) {
    from.dispatchEvent(new FocusEvent("focusout", { bubbles: true }));
    window.dispatchEvent(new FocusEvent("blur"));
  }
  const comeBack = (to: Element) => to.dispatchEvent(new FocusEvent("focusin", { bubbles: true }));

  // WHY: a consent ticked before its link opened a new tab was never reported.
  it("is left when the window loses the focus, and once only without a change", () => {
    const { left, a, b, outside } = group();
    a.focus();
    leaveWindow(a);
    expect(left).toHaveBeenCalledTimes(1);
    comeBack(a);
    leaveWindow(a);
    comeBack(a);
    b.focus();
    outside.focus();
    expect(left).toHaveBeenCalledTimes(1);

    a.focus();
    leaveWindow(a);
    comeBack(a);
    a.dispatchEvent(new Event("change", { bubbles: true }));
    outside.focus();
    expect(left).toHaveBeenCalledTimes(3);
  });

  // WHY: its `mouseup` goes to the context menu, and the group was in use for ever.
  it("a press of another button is none", () => {
    const { left, a, outside } = group();
    a.focus();
    a.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, button: 2 }));
    outside.focus();
    expect(left).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["the mouse moves without its button", () => new MouseEvent("mousemove", { buttons: 0 })],
    ["a menu opens", () => new MouseEvent("contextmenu", { buttons: 1 })],
    ["the window loses the focus", () => new FocusEvent("blur")],
  ])("a press whose release never arrives is over when %s", async (_, event) => {
    const { left, a } = group();
    a.focus();
    press(a.parentElement!);
    a.blur();
    window.dispatchEvent(new MouseEvent("mousemove", { buttons: 1 }));
    await new Promise((resolve) => setTimeout(resolve));
    expect(left).not.toHaveBeenCalled();
    window.dispatchEvent(event());
    await new Promise((resolve) => setTimeout(resolve));
    expect(left).toHaveBeenCalledTimes(1);
  });

  it("stopped during a press, it is not left, listens no more, and can start again", async () => {
    const listeners = listenersOn(window);
    const { use, left, a, outside } = group();
    const stop = use.start();
    a.focus();
    press(a);
    a.blur();
    expect(listeners.size).toBeGreaterThan(0);
    stop();
    expect(listeners.size).toBe(0);
    await release(a);
    expect(left).not.toHaveBeenCalled();
    const stopAgain = use.start();
    a.focus();
    outside.focus();
    expect(left).toHaveBeenCalledTimes(1);
    stopAgain();
  });
});

describe("clearKeepingFocus", () => {
  function section(html: string, replaced?: string) {
    const root = render(`<p></p>${html}`);
    const field = root.children[1] as HTMLElement;
    const pressed = field.querySelector<HTMLElement>(".x")!;
    pressed.focus();
    const clear = () => {
      if (replaced) field.outerHTML = replaced;
      else pressed.remove();
    };
    return { root, field, clear };
  }

  it("to the button given, else the header of a section that stays", async () => {
    const html =
      "<details open><summary tabindex=0><button class=x></button></summary><button class=add></button></details>";
    const open = section(html);
    const add = open.field.querySelector<HTMLElement>(".add")!;
    await clearKeepingFocus(open.clear, open.field, () => add);
    expect(document.activeElement).toBe(add);

    const closed = section(html);
    const hidden = closed.field.querySelector<HTMLButtonElement>(".add")!;
    hidden.disabled = true; // happy-dom focuses what a closed section hides
    await clearKeepingFocus(closed.clear, closed.field, () => hidden);
    expect(document.activeElement).toBe(closed.field.querySelector("summary"));
  });

  it("to what sets it again, where that takes the place of the field", async () => {
    const { root, field, clear } = section(
      "<details><summary><button class=x></button></summary></details>",
      "<div><button>Add</button></div>",
    );
    await clearKeepingFocus(clear, field);
    expect(document.activeElement).toBe(root.querySelector("button"));
  });

  it("leaves the focus alone where it went elsewhere", async () => {
    const other = render("<input>").querySelector("input")!;
    const { field, clear } = section("<div><button class=x></button><button></button></div>");
    await clearKeepingFocus(() => {
      clear();
      other.focus();
    }, field);
    expect(document.activeElement).toBe(other);
  });
});

describe("focusFirstField", () => {
  function dialog(html: string) {
    const el = render(html);
    el.tabIndex = -1;
    el.focus();
    return el;
  }

  it("the first field that can be edited, quietly, else the submit button", () => {
    const el = dialog(
      "<button></button><input readonly><input disabled><input type=checkbox><button type=submit></button>",
    );
    const box = el.querySelector<HTMLElement>("[type=checkbox]")!;
    let quietly: boolean | undefined;
    box.addEventListener("focus", () => (quietly = isQuietFocus()));
    focusFirstField(el);
    expect(document.activeElement).toBe(box);
    expect(quietly).toBe(true);
    box.remove();
    focusFirstField(el);
    expect(document.activeElement).toBe(el.querySelector("[type=submit]"));
  });

  // WHY: the focus stayed on the dialog, where no key does anything.
  it("a button of a form that is only read, once the form is there", () => {
    const html = "<button disabled></button><button class=edit></button>";
    const el = dialog(html);
    focusFirstField(el);
    expect(document.activeElement).toBe(el);
    el.insertAdjacentHTML("afterbegin", "<form><input readonly></form>");
    focusFirstField(el);
    expect(document.activeElement).toBe(el.querySelector(".edit"));
  });

  it("leaves the focus where the user has put it", () => {
    const el = dialog("<button></button><input>");
    const button = el.querySelector("button")!;
    button.focus();
    focusFirstField(el);
    expect(document.activeElement).toBe(button);
  });

  it("waits for a field that is loading", async () => {
    const el = dialog("<p><span aria-busy=true></span></p><input>");
    focusFirstField(el);
    expect(document.activeElement).toBe(el);
    el.querySelector("p")!.innerHTML = "<input class=picker>";
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(el.querySelector(".picker"));
  });

  const FILLED = "<input role=combobox value=BER class=filled>";
  // WHY: the dialog of a stored record opened on its first picker, though the user came to edit.
  it("passes over a picker that holds a value, unless there is no other field", () => {
    const el = dialog(`${FILLED}<input class=next><button type=submit></button>`);
    focusFirstField(el);
    expect(document.activeElement).toBe(el.querySelector(".next"));
    el.querySelector(".next")!.remove();
    el.focus();
    let quietly: boolean | undefined;
    el.querySelector(".filled")!.addEventListener("focus", () => (quietly = isQuietFocus()));
    focusFirstField(el);
    expect(document.activeElement).toBe(el.querySelector(".filled"));
    expect(quietly).toBe(true);
  });

  it("waits for one that is loading behind a picker that holds a value", async () => {
    const el = dialog(`${FILLED}<p><span aria-busy=true></span></p><input>`);
    focusFirstField(el);
    expect(document.activeElement).toBe(el);
    el.querySelector("p")!.innerHTML = "<input role=combobox class=picker>";
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(el.querySelector(".picker"));
  });

  const HIDDEN = '<div style="display:none">';
  // WHY: a picker that is hidden asks nothing, so it stays loading, and no field got the focus.
  it("passes over a picker that is hidden", () => {
    const el = dialog(`${HIDDEN}<span aria-busy=true></span></div><input>`);
    focusFirstField(el);
    expect(document.activeElement).toBe(el.querySelector("input"));
  });

  it("waits for one that is loading behind fields nobody can edit", async () => {
    const el = dialog(
      `${HIDDEN}<input></div><input disabled><p><span aria-busy=true></span></p><input>`,
    );
    focusFirstField(el);
    expect(document.activeElement).toBe(el);
    el.querySelector("p")!.innerHTML = "<input class=picker>";
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(el.querySelector(".picker"));
  });

  it("waits no more for one that hides meanwhile", async () => {
    const el = dialog("<p><span aria-busy=true></span></p><input>");
    focusFirstField(el);
    el.querySelector("p")!.style.display = "none";
    await new Promise((resolve) => setTimeout(resolve));
    expect(document.activeElement).toBe(el.querySelector("input"));
  });
});

describe("pressKeepingFocus", () => {
  function control(count: number) {
    const el = render(`${"<button class=chip></button>".repeat(count)}<input><button></button>`);
    const input = el.querySelector("input")!;
    let quietly: boolean | undefined;
    input.addEventListener("focus", () => (quietly = isQuietFocus()));
    const chips = () => el.querySelectorAll<HTMLElement>(".chip");
    const button = el.querySelector<HTMLButtonElement>("input + button")!;
    return { input, chips, button, isQuiet: () => quietly };
  }

  it("to the input, quietly, when the button is gone or disabled", async () => {
    const { input, button, isQuiet } = control(0);
    button.focus();
    await pressKeepingFocus(
      () => (button.disabled = true),
      () => input,
    );
    expect([document.activeElement, isQuiet()]).toEqual([input, true]);
    button.disabled = false;
    button.focus();
    await pressKeepingFocus(
      () => button.remove(),
      () => input,
    );
    expect(document.activeElement).toBe(input);
    // Safari does not focus a button that is clicked.
    input.blur();
    await pressKeepingFocus(
      () => {},
      () => input,
    );
    expect(document.activeElement).toBe(input);
  });

  // WHY: Safari puts the focus on the popup around a clicked button, and there it stayed.
  it("from the popup the button is in", async () => {
    const { input } = control(0);
    const popup = render("<div tabindex=-1><button></button></div>").querySelector("div")!;
    popup.focus();
    await pressKeepingFocus(
      () => (popup.querySelector("button")!.disabled = true),
      () => input,
    );
    expect(document.activeElement).toBe(input);
  });

  it("from the button of a chip to the next one, the one before, the input", async () => {
    const { input, chips } = control(3);
    const remove = (index: number) => {
      const pressed = chips()[index]!;
      pressed.focus();
      const press = () => pressed.remove();
      return pressKeepingFocus(press, () => input, { index, buttons: chips });
    };
    const [first, , last] = chips();
    await remove(1);
    expect(document.activeElement).toBe(last);
    await remove(1);
    expect(document.activeElement).toBe(first);
    await remove(0);
    expect(document.activeElement).toBe(input);
  });

  it("leaves the focus where it is, or went", async () => {
    const other = render("<input>").querySelector("input")!;
    const { input, button } = control(0);
    button.focus();
    await pressKeepingFocus(
      () => {},
      () => input,
    );
    expect(document.activeElement).toBe(button);
    await pressKeepingFocus(
      () => {
        button.remove();
        other.focus();
      },
      () => input,
    );
    expect(document.activeElement).toBe(other);
  });
});

describe("createBusyFocus", () => {
  it("gives the focus back after the busy phase; stopped, it listens no more", async () => {
    const listeners = listenersOn(document);
    const el = render("<input>");
    const input = el.querySelector("input")!;
    const busy = ref(false);
    const focus = createBusyFocus(
      () => el,
      () => busy.value,
    );
    focus.start()();
    const stop = focus.start();
    input.focus();
    busy.value = true;
    await nextTick();
    input.blur();
    busy.value = false;
    await nextTick();
    await nextTick();
    expect(document.activeElement).toBe(input);
    // Enter held since the submit does not submit again
    const held = new KeyboardEvent("keydown", {
      key: "Enter",
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    input.dispatchEvent(held);
    expect(held.defaultPrevented).toBe(true);
    stop();
    expect(listeners.size).toBe(0);
  });
});

describe("removeRowKeepingFocus", () => {
  const ROW = '<p><input readonly><input class="edit"><button class="x"></button></p>';
  function setup(rows: string[], addDisabled = false) {
    const el = render(
      `${rows.join("")}<button class="add"${addDisabled ? " disabled" : ""}></button>`,
    );
    const list = () => [...el.querySelectorAll("p")];
    const add = el.querySelector<HTMLElement>(".add")!;
    const button = (row: Element) => row.querySelector<HTMLElement>(".x");
    const remove = (index: number) =>
      removeRowKeepingFocus(() => list()[index]!.remove(), index, {
        rows: list,
        removeButton: button,
        addButton: () => add,
      });
    return { list, add, button, remove };
  }

  it("goes to the remove button of the next row, else of the one before, else the add button", async () => {
    const { list, add, button, remove } = setup([ROW, ROW, ROW]);
    const [first, second, third] = list();
    second!.querySelector<HTMLElement>(".edit")!.focus();
    await remove(1);
    expect(document.activeElement).toBe(button(third!));
    await remove(1);
    expect(document.activeElement).toBe(button(first!));
    await remove(0);
    expect(document.activeElement).toBe(add);
  });

  it("goes to the add button while the remove buttons are disabled", async () => {
    const { list, add, button, remove } = setup([ROW, ROW.replace("<button", "<button disabled")]);
    button(list()[0]!)!.focus();
    await remove(0);
    expect(document.activeElement).toBe(add);
  });

  it("goes to the first editable control, quietly, when no button takes it", async () => {
    const { list, button, remove } = setup(
      [ROW, "<p><input readonly><input class='edit'></p>"],
      true,
    );
    const edit = list()[1]!.querySelector<HTMLElement>(".edit")!;
    const quiet: boolean[] = [];
    edit.addEventListener("focus", () => quiet.push(isQuietFocus()));
    button(list()[0]!)!.focus();
    await remove(0);
    expect(document.activeElement).toBe(edit);
    edit.blur();
    edit.focus();
    expect(quiet).toEqual([true, false]);
  });

  it("leaves a focus elsewhere alone", async () => {
    const { remove } = setup([ROW, ROW, ROW]);
    const other = render("<input>").querySelector("input")!;
    other.focus();
    await remove(1);
    expect(document.activeElement).toBe(other);
    other.blur();
    await remove(0);
    expect(document.activeElement).toBe(document.body);
  });
});

describe("ignoreEnterUntilReleased", () => {
  it("holds back the repeats of Enter until a key is released", () => {
    const input = render("<input>").querySelector("input")!;
    const heard: string[] = [];
    input.addEventListener("keydown", (e) => heard.push(e.key));
    const press = (type: string, init: KeyboardEventInit) => {
      const event = new KeyboardEvent(type, { bubbles: true, cancelable: true, ...init });
      input.dispatchEvent(event);
      return event.defaultPrevented;
    };
    ignoreEnterUntilReleased();
    expect(press("keydown", { key: "Enter", repeat: true })).toBe(true);
    expect(press("keydown", { key: "a", repeat: true })).toBe(false);
    expect(press("keydown", { key: "Enter", repeat: true })).toBe(true);
    press("keyup", { key: "Enter" });
    expect(press("keydown", { key: "Enter", repeat: true })).toBe(false);

    ignoreEnterUntilReleased();
    expect(press("keydown", { key: "Enter" })).toBe(false);
    expect(press("keydown", { key: "Enter", repeat: true })).toBe(false);
    expect(heard).toEqual(["a", "Enter", "Enter", "Enter"]);
  });

  // WHY: "Add" moves the focus into the new input while Enter is still down: each repeat of the
  // key submitted the form there.
  const add = (el: HTMLElement) => () => el.append(document.createElement("input"));
  /** Whether a repeat of a key held since before does nothing in `el`. */
  function ignored(el: HTMLElement, key: string): boolean {
    const event = new KeyboardEvent("keydown", {
      key,
      repeat: true,
      bubbles: true,
      cancelable: true,
    });
    return !el.dispatchEvent(event);
  }
  const keyup = (key: string) => window.dispatchEvent(new KeyboardEvent("keyup", { key }));

  it.each<[string, (el: HTMLElement) => unknown]>([
    ["focusNewFocusableAfter", (el) => focusNewFocusableAfter(add(el), () => el)],
    ["focusFirstAfter", (el) => focusFirstAfter(add(el), () => el)],
    ["focusQuietly", (el) => (add(el)(), focusQuietly(el.querySelector("input")))],
    [
      "removeRowKeepingFocus",
      (el) => {
        el.innerHTML = "<p><button></button></p><p><input></p><button disabled></button>";
        el.querySelector("button")!.focus();
        return removeRowKeepingFocus(() => el.querySelector("p")!.remove(), 0, {
          rows: () => [...el.querySelectorAll("p")],
          removeButton: () => null,
          addButton: () => el.querySelector<HTMLElement>("button:disabled"),
        });
      },
    ],
  ])("%s: the key that moved the focus does nothing in the input while held", async (_, move) => {
    const el = render("");
    await move(el);
    const input = el.querySelector("input")!;
    expect(document.activeElement).toBe(input);
    expect([ignored(input, "Enter"), ignored(input, " ")]).toEqual([true, true]);
    // Shift of a held Shift+Enter
    keyup("Shift");
    expect(ignored(input, "Enter")).toBe(true);
    keyup("Enter");
    expect(ignored(input, "Enter")).toBe(false);
  });

  // WHY: the first field of a line or a variant is often a hidden one (its id, its kind), and an
  // input that is not shown refuses the focus: it stayed on the button, or was on the page.
  it.each<[string, (el: HTMLElement, add: () => void) => unknown]>([
    ["focusNewFocusableAfter", (el, add) => focusNewFocusableAfter(add, () => el)],
    ["focusFirstAfter", (el, add) => focusFirstAfter(add, () => el)],
  ])("%s: past an input that is not shown", async (_, move) => {
    const el = render("<button></button>");
    el.querySelector("button")!.focus();
    const line = '<p style="display: none"><input name="id" /></p><input name="product" />';
    await move(el, () => el.insertAdjacentHTML("beforeend", line));
    expect(document.activeElement).toBe(el.querySelector("[name=product]"));
  });

  it("leaves no more than one pair of listeners behind, however often it is called", () => {
    const add = vi.spyOn(window, "addEventListener");
    for (let i = 0; i < 3; i++) ignoreEnterUntilReleased();
    const signals = add.mock.calls.map(([, , o]) => (o as AddEventListenerOptions).signal!);
    expect(signals.filter((s) => !s.aborted)).toHaveLength(2);
    keyup("Enter");
    expect(signals.every((s) => s.aborted)).toBe(true);
  });
});

describe("createSection", () => {
  it("is in the store while started, and starts open only the first time", () => {
    const store = createNestedSectionsStore();
    const section = createSection({ path: "a", level: 1, defaultOpen: true }, store);
    expect(store.open.value.size).toBe(0);
    const stop = section.start();
    expect(section.isOpen.value).toBe(true);
    section.setOpen(false);
    stop();
    store.expandAll();
    expect(section.isOpen.value).toBe(false);
    section.start();
    expect(section.isOpen.value).toBe(false);
    store.expandAll();
    expect(section.isOpen.value).toBe(true);
  });

  it("rows that move up take their open state along", async () => {
    const store = createNestedSectionsStore();
    const rows = [1, 2].map((i) => reactive({ path: `r.${i}`, level: 1 }));
    const sections = rows.map((props) => createSection(props, store));
    for (const section of sections) section.start();
    sections[1]!.setOpen(true);
    rows[0]!.path = "r.0";
    rows[1]!.path = "r.1";
    await nextTick();
    expect(sections.map((s) => s.isOpen.value)).toEqual([false, true]);
    expect([...store.open.value]).toEqual(["r.1"]);
  });

  it("the root starts open and is in no store", () => {
    const store = createNestedSectionsStore({ defaultOpen: true });
    const section = createSection({ path: "", level: 0 }, store);
    section.start();
    expect([section.isOpen.value, store.open.value.size]).toEqual([true, 0]);
  });
});

describe("createSection before its start", () => {
  it("says open when it will start open, by its own default or its store's", () => {
    const props = { path: "a", level: 1 };
    const store = createNestedSectionsStore();
    expect(createSection(props, store).isOpen.value).toBe(false);
    const own = createSection({ ...props, defaultOpen: true }, store);
    expect(own.isOpen.value).toBe(true);
    const open = createNestedSectionsStore({ defaultOpen: true });
    expect(createSection(props, open).isOpen.value).toBe(true);
    expect([store.open.value.size, open.open.value.size]).toEqual([0, 0]);

    const stop = own.start();
    own.setOpen(false);
    expect(own.isOpen.value).toBe(false);
    stop();
  });
});

describe("createFieldShell", () => {
  it("an emptied optional field keeps its editor while focus is in it", () => {
    const model = reactive({ value: "a" as string | undefined });
    const props = reactive<FieldShellProps>({
      model,
      optional: true,
      optionalMode: "technical",
      hint: "Help",
      isDirty: true,
      inputId: "f",
      errorId: "f-err",
    });
    const container = ref(false);
    const hold = createEditingHold(container);
    const shell = createFieldShell(props, hold.editing);
    const stop = hold.start();
    expect(shell.showOptionalClear.value).toBe(true);
    hold.onFocusin();
    expect(shell.dirty.value).toBe(true);
    model.value = undefined;
    props.isDirty = false;
    expect([shell.showEditor.value, shell.dirty.value, container.value]).toEqual([
      true,
      true,
      true,
    ]);
    stop();
    expect([shell.showPlaceholder.value, shell.hint.value, container.value]).toEqual([
      true,
      undefined,
      false,
    ]);
  });
});

describe("keepTabInDialog", () => {
  function page(html: string) {
    document.body.innerHTML = html;
    const input = (id: string) => document.getElementById(id)!;
    return (from: string, shiftKey = false) => {
      input(from).focus();
      const event = new KeyboardEvent("keydown", { key: "Tab", shiftKey, cancelable: true });
      input(from).addEventListener("keydown", keepTabInDialog as EventListener, { once: true });
      input(from).dispatchEvent(event);
      return [document.activeElement!.id, event.defaultPrevented];
    };
  }

  it("goes round at the ends of the dialog, and leaves the rest to the browser", () => {
    const tab = page(
      `<button id="before"></button>
       <div role="dialog" data-state="open" tabindex="-1">
       <input id="a"><i tabindex="-1" id="no"></i><input id="b">
       <button id="c"></button><button id="off" disabled></button></div>`,
    );
    expect(tab("a", true)).toEqual(["c", true]);
    expect(tab("c")).toEqual(["a", true]);
    expect(tab("a")).toEqual(["a", false]);
    expect(tab("b", true)).toEqual(["b", false]);
  });

  it("stays on the only control; without a dialog it does nothing", () => {
    const modal = `<div role="alertdialog" aria-modal="true"><input id="a"></div>`;
    expect(page(modal)("a")).toEqual(["a", true]);
    expect(page(`<input id="a">`)("a")).toEqual(["a", false]);
  });

  it("leaves a panel of the page that keeps no focus, also one in a dialog", () => {
    const panel = `<div role="dialog"><input id="a"><input id="b"></div>`;
    expect(page(panel)("b")).toEqual(["b", false]);
    const around = `<div role="dialog" data-state="open" tabindex="-1">${panel}<input id="c"></div>`;
    expect(page(around)("b")).toEqual(["b", false]);
    expect(page(around)("c")).toEqual(["a", true]);
  });
});

describe("rememberFocus", () => {
  it("gives it back to what had it, quietly", () => {
    const [opener, other] = render("<input><button></button>").children as unknown as HTMLElement[];
    let quietly: boolean | undefined;
    opener!.focus();
    const giveBack = rememberFocus();
    other!.focus();
    opener!.addEventListener("focus", () => (quietly = isQuietFocus()));
    giveBack();
    expect([document.activeElement, quietly]).toEqual([opener, true]);
  });

  it("to the button of a menu for an entry of it, and to the opener it is given", () => {
    const el = render(
      "<button id=more></button><ul role=menu aria-labelledby=more><li tabindex=-1></li></ul><button></button>",
    );
    el.querySelector("li")!.focus();
    const giveBack = rememberFocus();
    el.querySelector("ul")!.remove();
    giveBack();
    expect(document.activeElement).toBe(el.querySelector("#more"));
    // Safari does not focus a button that is clicked.
    (document.activeElement as HTMLElement).blur();
    rememberFocus(el.lastElementChild)();
    expect(document.activeElement).toBe(el.lastElementChild);
  });

  it("leaves the focus alone when the opener is gone", () => {
    const el = render("<button></button><input>");
    el.querySelector("button")!.focus();
    const giveBack = rememberFocus();
    el.querySelector("button")!.remove();
    el.querySelector("input")!.focus();
    giveBack();
    expect(document.activeElement).toBe(el.querySelector("input"));
  });
});
