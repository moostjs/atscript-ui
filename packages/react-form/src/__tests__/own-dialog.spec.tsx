import { StrictMode, useLayoutEffect, useRef, type ReactNode } from "react";
import { describe, expect, it } from "vitest";
import { AsForm, createAsFormDef, focusFirstField, rememberFocus } from "../index";
import { HiddenFirstForm } from "./fixtures/forms.as";
import { types } from "./form-helpers";
import { control, render } from "./helpers";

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
