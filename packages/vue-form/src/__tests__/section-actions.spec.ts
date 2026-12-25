import { installDynamicResolver } from "@atscript/ui-fns";
import { beforeAll, expect, it } from "vitest";
import { SectionActionsForm } from "./fixtures/section-actions.as";
import { mountForm } from "./helpers";

beforeAll(() => installDynamicResolver());

function mountActions() {
  const { wrapper, formData } = mountForm(SectionActionsForm);
  const button = (text: string) =>
    wrapper.findAll<HTMLButtonElement>("button").find((b) => b.text() === text)!;
  return { wrapper, formData, button };
}

// WHY: the form looked for its actions at the top only, and emitted `unsupported-action`.
it("the button of a section is an action of the form", async () => {
  const { wrapper, button } = mountActions();
  await button("Resend").trigger("click");
  expect(wrapper.emitted("action")).toEqual([["resend", { contact: { phone: "" } }]]);
  expect(wrapper.emitted("unsupported-action")).toBeUndefined();
});
