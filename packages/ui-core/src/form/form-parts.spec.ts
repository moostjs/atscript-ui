import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref, shallowRef } from "vue";
import { createControlUse } from "./control-use";
import { createDropdown } from "./dropdown";
import { createEditingHold, createFieldShell, type FieldShellProps } from "./field-shell";
import {
  createBusyFocus,
  focusFirstAfter,
  focusNewFocusableAfter,
  focusQuietly,
  ignoreEnterUntilReleased,
  isQuietFocus,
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

/** The listeners on `targets` that were added and not removed. */
function listenersOn(...targets: (Document | Window)[]) {
  const on = new Set<unknown>();
  for (const target of targets) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    vi.spyOn(target, "addEventListener").mockImplementation(((type: string, fn: never) => {
      on.add(fn);
      add(type, fn, true);
    }) as never);
    vi.spyOn(target, "removeEventListener").mockImplementation(((type: string, fn: never) => {
      on.delete(fn);
      remove(type, fn, true);
    }) as never);
  }
  return on;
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

  it("the root is always open and in no store", () => {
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
