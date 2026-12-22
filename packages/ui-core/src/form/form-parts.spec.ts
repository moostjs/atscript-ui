import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive, ref, shallowRef } from "vue";
import { createDropdown } from "./dropdown";
import { createEditingHold, createFieldShell, type FieldShellProps } from "./field-shell";
import { createBusyFocus, isQuietFocus, removeRowKeepingFocus } from "./focus";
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

/** The listeners on the document that were added and not removed. */
function documentListeners() {
  const on = new Set<unknown>();
  const add = document.addEventListener.bind(document);
  const remove = document.removeEventListener.bind(document);
  vi.spyOn(document, "addEventListener").mockImplementation(((type: string, fn: never) => {
    on.add(fn);
    add(type, fn, true);
  }) as never);
  vi.spyOn(document, "removeEventListener").mockImplementation(((type: string, fn: never) => {
    on.delete(fn);
    remove(type, fn, true);
  }) as never);
  return on;
}

describe("createDropdown", () => {
  it("Escape and a press outside close it; it listens only while open and started", async () => {
    const listeners = documentListeners();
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
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", cancelable: true }));
    await nextTick();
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

describe("createBusyFocus", () => {
  it("gives the focus back after the busy phase; stopped, it listens no more", async () => {
    const listeners = documentListeners();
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
