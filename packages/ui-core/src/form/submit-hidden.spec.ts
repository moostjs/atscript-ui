import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { installDynamicResolver } from "@atscript/ui-fns";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { texts } from "../__tests__/form-helpers";
import {
  BothSubmitForm,
  ComputedSubmitForm,
  NoSubmitForm,
} from "../__tests__/fixtures/submit-hidden.as";
import { TripForm } from "../__tests__/fixtures/trip-form.as";
import { createAsFormDef } from "./create-as-form-def";
import { createForm } from "./create-form";

beforeAll(() => installDynamicResolver());

function formOf(type: TAtscriptAnnotatedType) {
  const { def, formData } = createAsFormDef(type);
  const submit = vi.fn();
  const context = ref<Record<string, unknown>>({});
  const form = createForm<{ value: Record<string, unknown> }>(
    {
      def: () => def,
      formData: () => formData as { value: Record<string, unknown> },
      formContext: () => context.value,
      firstValidation: () => "none",
      emits: { submit },
    },
    { texts },
  );
  return { form, submit, context };
}

/** An Enter in the one input of a form. */
const enter = () => new SubmitEvent("submit", { submitter: null });
const button = () =>
  new SubmitEvent("submit", { submitter: document.createElement("button") as HTMLElement });

describe("a form whose model hides the submit button", () => {
  it("says so, by a flag or a function of the data and the context", () => {
    expect(formOf(TripForm).form.submitHidden.value).toBe(false);
    const { form } = formOf(NoSubmitForm);
    expect([form.submitHidden.value, form.slotProps.value.submitHidden]).toEqual([true, true]);
    const computed = formOf(ComputedSubmitForm);
    expect(computed.form.submitHidden.value).toBe(false);
    computed.form.data.value.value.name = "hide";
    computed.context.value = { hide: true };
    expect(computed.form.submitHidden.value).toBe(true);
    expect(formOf(BothSubmitForm).form.submitHidden.value).toBe(false);
  });

  it("is not submitted by Enter, but by a button that names it and from code", () => {
    const { form, submit } = formOf(NoSubmitForm);
    expect(form.onSubmit(enter())).toEqual({ ok: false, errors: [] });
    expect(submit).not.toHaveBeenCalled();
    form.onSubmit(button());
    form.onSubmit();
    form.onSubmit(new MouseEvent("click"));
    expect(submit).toHaveBeenCalledTimes(3);
  });

  it("Enter submits every other form", () => {
    const { form, submit, context } = formOf(ComputedSubmitForm);
    form.onSubmit(enter());
    expect(submit).toHaveBeenCalledTimes(1);
    context.value = { hide: true };
    form.onSubmit(enter());
    expect(submit).toHaveBeenCalledTimes(1);
  });
});
