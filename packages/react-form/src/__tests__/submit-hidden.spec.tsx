import { describe, expect, it, vi } from "vitest";
import { AsForm, useAsForm, useAsFormDef, type AsFormHandle } from "../index";
import { NoSubmitForm, ComputedSubmitForm } from "./fixtures/submit-hidden.as";
import { renderForm, types } from "./form-helpers";
import { render, type } from "./helpers";

/** As a browser submits a form with one text input, button or not. */
const enter = (form: Element) =>
  form.dispatchEvent(
    new SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: null }),
  );

describe("a form whose model hides the submit button", () => {
  it("has none, and Enter does not submit it; `submit()` from code does", async () => {
    const onSubmit = vi.fn();
    let form!: AsFormHandle;
    function Page() {
      const options = useAsFormDef(NoSubmitForm);
      form = useAsForm({ ...options, onSubmit });
      return <AsForm form={form} types={types} renderSubmit={() => <button>Own</button>} />;
    }
    const { container } = await render(<Page />);
    expect(container.querySelector("button")).toBeNull();
    expect(form.getState().submitHidden).toBe(true);
    // Not sent by the browser either.
    expect(enter(container.querySelector("form")!)).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(form.submit()).toMatchObject({ ok: true });
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it("follows a function of the data", async () => {
    const { container } = await renderForm(ComputedSubmitForm);
    expect(container.querySelector(".as-submit-btn")).not.toBeNull();
    await type(container.querySelector("input")!, "hide");
    expect(container.querySelector(".as-submit-btn")).toBeNull();
  });

  it("the app's `hideSubmit` hides it in any case, and Enter submits as before", async () => {
    const onSubmit = vi.fn();
    function Page() {
      return (
        <AsForm
          {...useAsFormDef(ComputedSubmitForm)}
          types={types}
          onSubmit={onSubmit}
          hideSubmit
        />
      );
    }
    const { container } = await render(<Page />);
    expect(container.querySelector(".as-submit-btn")).toBeNull();
    enter(container.querySelector("form")!);
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});
