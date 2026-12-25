import { StrictMode, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { renderToString } from "react-dom/server";
import { Dialog, DropdownMenu } from "radix-ui";
import { describe, expect, it } from "vitest";
import {
  AsForm,
  createAsFormDef,
  focusFirstField,
  rememberFocus,
  useAsFocusReturn,
} from "../index";
import { HiddenFirstForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { button, click, control, press, render, settle } from "./helpers";

function Sheet({ children }: { children: ReactNode }) {
  const sheet = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const giveBack = rememberFocus();
    sheet.current!.focus();
    focusFirstField(sheet.current);
    return giveBack;
  }, []);
  return (
    <div ref={sheet} role="dialog" tabIndex={-1}>
      {children}
    </div>
  );
}

describe("a dialog of the app", () => {
  it.each([
    ["", (node: ReactNode) => node],
    [", in StrictMode", (node: ReactNode) => <StrictMode>{node}</StrictMode>],
  ])("has the focus in its first field, and gives it back%s", async (_, wrap) => {
    const { def, formData } = createAsFormDef(HiddenFirstForm);
    const page = (isOpen: boolean) =>
      wrap(
        <>
          <button type="button">Edit</button>
          {isOpen && (
            <Sheet>
              <AsForm def={def} formData={formData} types={types} />
            </Sheet>
          )}
        </>,
      );
    const { container, rerender } = await render(page(false));
    const opener = container.querySelector("button")!;
    opener.focus();
    await rerender(page(true));
    expect(document.activeElement).toBe(control(container, "Weight"));
    await rerender(page(false));
    expect(document.activeElement).toBe(opener);
  });
});

// WHY: Radix left the focus on the page when an entry of a menu had opened the dialog.
describe("useAsFocusReturn, for a dialog of Radix", () => {
  function Page() {
    const [open, setOpen] = useState(false);
    const onCloseAutoFocus = useAsFocusReturn(open);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          Open
        </button>
        <DropdownMenu.Root>
          <DropdownMenu.Trigger>Menu</DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content>
              <DropdownMenu.Item onSelect={() => setOpen(true)}>Edit</DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
        <Dialog.Root open={open} onOpenChange={setOpen}>
          <Dialog.Portal>
            <Dialog.Content aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
              <Dialog.Title>Edit</Dialog.Title>
              <Dialog.Close>Done</Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </>
    );
  }

  it.each([
    ["the button that opened it", "Open"],
    ["the menu's button, for an entry of the menu", "Menu"],
  ])("goes back to %s", async (_, name) => {
    const { container } = await render(
      <StrictMode>
        <Page />
      </StrictMode>,
    );
    const opener = button(container, name);
    // Twice: what had the focus is read each time.
    for (let time = 0; time < 2; time++) {
      opener.focus();
      if (name === "Menu") {
        press(opener, "Enter");
        await settle();
        const entry = document.querySelector<HTMLElement>("[role=menuitem]")!;
        entry.focus();
        await click(entry);
      } else await click(opener);
      expect(button(document, "Done")).toBe(document.activeElement);
      await click(button(document, "Done"));
      expect(document.activeElement).toBe(opener);
    }
  });

  it("renders on a server", () => {
    function Open() {
      useAsFocusReturn(true);
      return <p>open</p>;
    }
    expect(renderToString(<Open />)).toBe("<p>open</p>");
  });
});
