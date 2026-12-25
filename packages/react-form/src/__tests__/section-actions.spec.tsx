import { expect, it, vi } from "vitest";
import { SectionActionsForm } from "./fixtures/section-actions.as";
import { renderForm } from "./form-helpers";
import { button, click, settle } from "./helpers";

async function renderActions() {
  const onAction = vi.fn();
  const onUnsupportedAction = vi.fn();
  const rendered = await renderForm(SectionActionsForm, undefined, {
    onAction,
    onUnsupportedAction,
  });
  return { ...rendered, onAction, onUnsupportedAction };
}

// WHY: the form looked for its actions at the top only, and called `onUnsupportedAction`.
it("the button of a section is an action of the form", async () => {
  const { container, onAction, onUnsupportedAction } = await renderActions();
  await click(button(container, "Resend"));
  expect(onAction.mock.calls).toEqual([["resend", { contact: { phone: "" } }]]);
  expect(onUnsupportedAction).not.toHaveBeenCalled();
});

// WHY: `@ui.form.disabled` on an action did nothing.
it("a disabled action is a disabled button", async () => {
  const { container, data, onAction } = await renderActions();
  expect(button(container, "Never").disabled).toBe(true);
  expect(button(container, "Resend").disabled).toBe(false);
  data.locked = true;
  await settle();
  expect(button(container, "Resend").disabled).toBe(true);
  await click(button(container, "Resend"));
  expect(onAction).not.toHaveBeenCalled();
});
