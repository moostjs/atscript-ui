import { ref } from "@atscript/ui-core/reactivity";
import { describe, expect, it, vi } from "vitest";
import { AsMultiSelect, type AsMultiSelectProps } from "../index";
import { useTracked } from "../reactivity";
import { PickersForm } from "./fixtures/forms.as";
import { renderForm, types } from "./form-helpers";
import { button, click, control, field, input, press, settle, type } from "./helpers";

const list = (root: ParentNode) => root.querySelector("[role=listbox]");
const options = (root: ParentNode) => [...root.querySelectorAll<HTMLElement>("[role=option]")];
const marked = (root: ParentNode) => root.querySelector("[data-highlighted]")?.textContent;

describe("the searchable list of a multi-select", () => {
  async function fruit(value: string[] = []) {
    const rendered = await renderForm(PickersForm, { fruit: value });
    const shell = field(rendered.container, "Fruit");
    return { ...rendered, shell, text: control(rendered.container, "Fruit") };
  }

  it("opens on focus with the first option marked, moves the mark, picks and stays open", async () => {
    const { shell, text, data } = await fruit();
    text.focus();
    await settle();
    expect([text.getAttribute("role"), text.getAttribute("aria-expanded")]).toEqual([
      "combobox",
      "true",
    ]);
    expect(list(shell)!.id).toBe(text.getAttribute("aria-controls"));
    expect(marked(shell)).toBe("Apple");
    press(text, "End");
    await settle();
    expect(marked(shell)).toBe("Cherry");
    press(text, "ArrowUp");
    await settle();
    expect(document.getElementById(text.getAttribute("aria-activedescendant")!)!.textContent).toBe(
      "Banana",
    );
    expect(press(text, "Enter").defaultPrevented).toBe(true);
    await settle();
    expect(data.fruit).toEqual(["banana"]);
    expect(options(shell)[2]!.getAttribute("aria-selected")).toBe("true");
    expect(list(shell)).not.toBeNull();
  });

  it("finds options by what is typed, and marks the first of them", async () => {
    const { shell, text, data } = await fruit(["cherry"]);
    await type(text, "ap");
    expect(options(shell).map((option) => option.textContent)).toEqual(["Apple", "Apricot"]);
    expect(marked(shell)).toBe("Apple");
    press(text, "Enter");
    await type(text, "xx");
    expect(list(shell)!.textContent).toBe("No matches");
    // The list is open: Enter is not the form's.
    expect(press(text, "Enter").defaultPrevented).toBe(true);
    expect(data.fruit).toEqual(["cherry", "apple"]);
  });

  it("leaves Enter to the form while it is closed, and to the input method while it composes", async () => {
    const { shell, text, data } = await fruit();
    text.focus();
    await settle();
    expect(press(text, "Enter", { isComposing: true }).defaultPrevented).toBe(false);
    // Safari has ended the composition by then.
    expect(press(text, "Enter", { keyCode: 229 } as KeyboardEventInit).defaultPrevented).toBe(
      false,
    );
    press(text, "Escape");
    await settle();
    expect(list(shell)).toBeNull();
    expect(press(text, "Enter").defaultPrevented).toBe(false);
    expect(data.fruit).toEqual([]);
    press(text, "ArrowDown");
    await settle();
    expect(marked(shell)).toBe("Apple");
  });

  it("picks, removes and clears with the mouse, and the focus stays in the input", async () => {
    const { shell, text, data } = await fruit();
    text.focus();
    await settle();
    await click(options(shell)[0]);
    await click(options(shell)[1]);
    expect(document.activeElement).toBe(text);
    await click(button(shell, "Remove Apple"));
    expect(data.fruit).toEqual(["apricot"]);
    await click(button(shell, "Select all"));
    expect(data.fruit).toHaveLength(4);
    await click(button(shell, "Clear"));
    expect(data.fruit).toEqual([]);
  });

  // WHY: Playwright's WebKit makes no click from a tap whose `pointerdown` was cancelled.
  it("cancels the `mousedown` on an option, which takes the focus, and not the `pointerdown`", async () => {
    const { shell, text } = await fruit();
    text.focus();
    await settle();
    const option = options(shell)[0]!;
    const init = { bubbles: true, cancelable: true };
    expect(option.dispatchEvent(new PointerEvent("pointerdown", init))).toBe(true);
    expect(option.dispatchEvent(new MouseEvent("mousedown", init))).toBe(false);
  });

  it("is reported once it is left, and hides the server's error at an edit", async () => {
    const onChange = vi.fn();
    const { container } = await renderForm(
      PickersForm,
      { fruit: ["apple", "cherry"] },
      { onChange, errors: { fruit: "Refused" } },
    );
    const changes = () => onChange.mock.calls.map((call) => call.slice(0, 3));
    const shell = field(container, "Fruit");
    // Without any focus: at once.
    await click(button(shell, "Remove Apple"));
    expect(shell.textContent).not.toContain("Refused");
    expect(changes()).toEqual([["update", "fruit", ["cherry"]]]);
    const text = control(container, "Fruit");
    text.focus();
    await settle();
    await click(options(shell)[0]);
    text.blur();
    await settle();
    // The list is still in use.
    expect(changes()).toHaveLength(1);
    press(text, "Escape");
    text.blur();
    await settle();
    expect(changes().slice(1)).toEqual([["update", "fruit", ["cherry", "apple"]]]);
  });

  // WHY: the button that had the focus is gone, and the focus went to the page.
  it("keeps the focus at a press of its buttons, which is told once", async () => {
    const onChange = vi.fn();
    const { container } = await renderForm(
      PickersForm,
      { fruit: ["apple", "banana", "cherry"] },
      { onChange },
    );
    const updates = () => onChange.mock.calls.map((call) => call[2]);
    const shell = field(container, "Fruit");
    const text = control(container, "Fruit");
    const pressed = async (name: string) => {
      const pressing = button(shell, name);
      pressing.focus();
      await click(pressing);
      return document.activeElement;
    };
    expect(await pressed("Remove Banana")).toBe(button(shell, "Remove Cherry"));
    expect(await pressed("Remove Cherry")).toBe(button(shell, "Remove Apple"));
    expect(updates()).toEqual([["apple", "cherry"], ["apple"]]);
    expect(await pressed("Clear selection")).toBe(text);
    expect(list(shell)).toBeNull();
    text.blur();
    expect(updates().slice(2)).toEqual([[]]);

    text.focus();
    await settle();
    expect(await pressed("Select all")).toBe(text);
    expect(await pressed("Clear")).toBe(text);
    expect(await pressed("Select all")).toBe(text);
    expect(list(shell)).not.toBeNull();
    press(text, "Escape");
    await settle();
    expect(updates()).toHaveLength(3);
    text.blur();
    expect(updates().slice(3)).toEqual([["apple", "apricot", "banana", "cherry"]]);
  });

  it("gives the focus back to the input for Escape on a button below the list", async () => {
    const { shell, text } = await fruit(["apple"]);
    text.focus();
    await settle();
    const clear = button(shell.querySelector(".as-multi-select-footer")!, "Clear");
    clear.focus();
    press(clear, "Escape");
    await settle();
    expect(list(shell)).toBeNull();
    expect(document.activeElement).toBe(text);
  });

  it("can be put elsewhere, and works there", async () => {
    const elsewhere = document.body.appendChild(document.createElement("div"));
    const { container, data } = await renderForm(PickersForm, {}, {
      types: {
        ...types,
        multiselect: (props: AsMultiSelectProps) => (
          <AsMultiSelect {...props} popupContainer={elsewhere} />
        ),
      },
    } as object);
    control(container, "Fruit").focus();
    await settle();
    expect(list(container)).toBeNull();
    await click(options(elsewhere)[1]);
    expect(data.fruit).toEqual(["apricot"]);
    expect(list(elsewhere)).not.toBeNull();
  });

  it("closes for a press outside, which goes no further", async () => {
    const { container, shell, text } = await fruit();
    const outside = vi.fn();
    document.addEventListener("pointerdown", outside);
    text.focus();
    await settle();
    const press = () =>
      control(container, "Title").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    press();
    await settle();
    expect(list(shell)).toBeNull();
    expect(outside).not.toHaveBeenCalled();
    press();
    expect(outside).toHaveBeenCalledTimes(1);
    document.removeEventListener("pointerdown", outside);
  });
});

// WHY: the list could not be closed any more, and ended every press on the page.
describe("a field locked while its list is open", () => {
  it.each(["disabled", "readonly"])("closes it, and it stays closed: %s", async (prop) => {
    const locked = ref(false);
    const { container } = await renderForm(PickersForm, {}, {
      types: {
        ...types,
        multiselect: function Fruit(props: AsMultiSelectProps) {
          return <AsMultiSelect {...props} {...{ [prop]: useTracked(locked) }} />;
        },
      },
    } as object);
    control(container, "Fruit").focus();
    await settle();
    expect(list(container)).not.toBeNull();
    locked.value = true;
    await settle();
    expect(list(container)).toBeNull();
    const outside = vi.fn();
    document.addEventListener("pointerdown", outside);
    document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    document.removeEventListener("pointerdown", outside);
    expect(outside).toHaveBeenCalledTimes(1);
    locked.value = false;
    await settle();
    expect(list(container)).toBeNull();
  });
});

describe("tags", () => {
  async function tags(value: string[] = []) {
    const onSubmit = vi.fn();
    const rendered = await renderForm(PickersForm, { tags: value }, { onSubmit });
    const shell = field(rendered.container, "Tags");
    const chips = () =>
      [...shell.querySelectorAll(".as-multi-select-chip")].map((c) => c.textContent);
    return { ...rendered, shell, chips, text: control(rendered.container, "Tags") };
  }

  it("are added by Enter, a comma, a paste and leaving the input", async () => {
    const { text, data, chips } = await tags();
    await type(text, "one");
    expect(press(text, "Enter").defaultPrevented).toBe(true);
    await settle();
    expect(text.value).toBe("");
    await type(text, "two,");
    const paste = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { getData: () => "three, four" },
    });
    text.dispatchEvent(paste);
    await settle();
    await type(text, "five");
    text.blur();
    await settle();
    expect(data.tags).toEqual(["one", "two", "three", "four", "five"]);
    expect(chips()).toEqual(data.tags);
  });

  it("leave one that is there already in the input", async () => {
    const { text, data } = await tags(["one"]);
    await type(text, "one");
    expect(press(text, "Enter").defaultPrevented).toBe(true);
    await settle();
    expect([data.tags, text.value]).toEqual([["one"], "one"]);
  });

  it("are marked, then removed by Backspace", async () => {
    const { text, data, shell } = await tags(["one", "two"]);
    text.focus();
    press(text, "Backspace");
    await settle();
    expect(shell.querySelector("[data-state=active]")!.textContent).toBe("two");
    expect(data.tags).toEqual(["one", "two"]);
    press(text, "Backspace");
    await settle();
    expect(data.tags).toEqual(["one"]);
  });

  // WHY: the button of the last tag is gone with it, and the focus went to the page.
  it("keep the focus in the field when their × is pressed", async () => {
    const { shell, text, data } = await tags(["one", "two", "three"]);
    const pressed = async (name: string) => {
      const pressing = button(shell, name);
      pressing.focus();
      await click(pressing);
      return document.activeElement;
    };
    expect(await pressed("Remove one")).toBe(button(shell, "Remove two"));
    expect(await pressed("Remove three")).toBe(button(shell, "Remove two"));
    expect(await pressed("Remove two")).toBe(text);
    expect(data.tags).toEqual([]);
  });

  it("leave the Enter that confirms a composition alone", async () => {
    const { text, data } = await tags();
    text.focus();
    input(text, "に", { isComposing: true });
    expect(press(text, "Enter", { isComposing: true }).defaultPrevented).toBe(false);
    await settle();
    expect(data.tags).toEqual([]);
  });
});

describe("a reference field", () => {
  it("without a dictionary is a text input", async () => {
    const { container, data } = await renderForm(PickersForm);
    const text = control(container, "Country");
    expect(text.getAttribute("role")).toBeNull();
    await type(text, "de");
    expect(data.country).toBe("de");
  });
});

describe("the values of a picker", () => {
  it("are part of the form as the browser sends it", async () => {
    const { form } = await renderForm(PickersForm, { fruit: ["apple", "cherry"] });
    expect(new FormData(form).getAll("fruit")).toEqual(["apple", "cherry"]);
  });
});
