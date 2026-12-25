import { expect, it, vi } from "vitest";
import { SectionActionsForm } from "./fixtures/section-actions.as";
import { renderForm } from "./form-helpers";
import { button, click } from "./helpers";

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
