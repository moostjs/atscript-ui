import { Dialog } from "radix-ui";
import { describe, expect, it, vi } from "vitest";
import { AsForm, createAsFormDef, useAsDropdown } from "../index";
import { ListsForm, PickersForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { button, click, control, press, render, settle } from "./helpers";

/** A form in a dialog, as an app has it. */
async function inDialog(type: typeof ListsForm | typeof PickersForm) {
  const onOpenChange = vi.fn();
  const { def, formData } = createAsFormDef(type);
  await render(
    <Dialog.Root open onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay data-testid="overlay" />
        <Dialog.Content aria-describedby={undefined}>
          <Dialog.Title>Edit</Dialog.Title>
          <AsForm def={def} formData={formData} types={types} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>,
  );
  // Radix listens for a press outside from the next task on.
  await settle();
  return { onOpenChange, dialog: document.querySelector<HTMLElement>("[role=dialog]")! };
}

async function pressOn(element: Element) {
  element.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true }));
  await click(element);
  // Radix closes a dialog in the task after the click.
  await settle();
}

describe("a list open in a dialog", () => {
  it("closes alone for Escape, the dialog for the next one", async () => {
    const { dialog, onOpenChange } = await inDialog(PickersForm);
    const fruit = control(dialog, "Fruit");
    fruit.focus();
    await settle();
    expect(dialog.querySelector("[role=listbox]")).not.toBeNull();
    press(fruit, "Escape");
    await settle();
    expect(dialog.querySelector("[role=listbox]")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    press(fruit, "Escape");
    await settle();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("closes alone for a press outside of the dialog", async () => {
    const { dialog, onOpenChange } = await inDialog(PickersForm);
    control(dialog, "Fruit").focus();
    await settle();
    const overlay = document.querySelector("[data-testid=overlay]")!;
    await pressOn(overlay);
    expect(dialog.querySelector("[role=listbox]")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    await pressOn(overlay);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("does not let Tab out of the dialog, at either end", async () => {
    const { dialog } = await inDialog(PickersForm);
    const fruit = control(dialog, "Fruit");
    fruit.focus();
    await settle();
    expect(dialog.querySelector("[role=listbox]")).not.toBeNull();
    press(fruit, "Tab", { shiftKey: true });
    const submit = dialog.querySelector("[type=submit]");
    expect(submit).not.toBeNull();
    expect(document.activeElement).toBe(submit);
    // The buttons below a list come last when its field does.
    fruit.focus();
    await settle();
    const below = [...dialog.querySelectorAll<HTMLElement>(".as-multi-select-footer-action")];
    submit!.remove();
    control(dialog, "Title").disabled = true;
    control(dialog, "Tags").disabled = true;
    control(dialog, "Country").disabled = true;
    const last = below.findLast((el) => !el.matches(":disabled"))!;
    last.focus();
    press(last, "Tab");
    expect(document.activeElement).toBe(fruit);
  });
});

describe("a menu whose button locks", () => {
  it("closes, and stays closed", async () => {
    function Menu({ locked }: { locked: boolean }) {
      const { ref, isOpen, toggle } = useAsDropdown<HTMLDivElement>({ locked });
      return (
        <div ref={ref}>
          <button onClick={toggle}>Menu</button>
          {isOpen && <p>open</p>}
        </div>
      );
    }
    const { container, rerender } = await render(<Menu locked={false} />);
    await click(button(container, "Menu"));
    expect(container.querySelector("p")).not.toBeNull();
    await rerender(<Menu locked />);
    expect(container.querySelector("p")).toBeNull();
    await rerender(<Menu locked={false} />);
    expect(container.querySelector("p")).toBeNull();
  });
});

describe("a menu open in a dialog", () => {
  it("closes alone for Escape, and its button has the focus, also where a click gives it none", async () => {
    const { dialog, onOpenChange } = await inDialog(ListsForm);
    const add = button(dialog, "Add entry");
    // As in Safari: a click on a button does not focus it.
    (document.activeElement as HTMLElement).blur();
    await click(add);
    const item = dialog.querySelector(".as-dropdown-item")!;
    expect(document.activeElement).not.toBe(add);
    press(item, "Escape");
    await settle();
    expect(dialog.querySelector(".as-dropdown-menu")).toBeNull();
    expect(document.activeElement).toBe(add);
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("closes alone for a press outside of the dialog", async () => {
    const { dialog, onOpenChange } = await inDialog(ListsForm);
    await click(button(dialog, "Add entry"));
    expect(dialog.querySelector(".as-dropdown-menu")).not.toBeNull();
    const overlay = document.querySelector("[data-testid=overlay]")!;
    await pressOn(overlay);
    expect(dialog.querySelector(".as-dropdown-menu")).toBeNull();
    expect(onOpenChange).not.toHaveBeenCalled();
    await pressOn(overlay);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
