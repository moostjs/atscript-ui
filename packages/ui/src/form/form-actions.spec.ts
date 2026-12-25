import { describe, expect, it } from "vitest";
import { createFormDef } from "./create-form-def";
import { getDeclaredFormAction, getDeclaredFormActions } from "./form-actions";
import { FormWithAction, SectionActionsForm } from "../__tests__/fixtures/create-form-def.as";

describe("getDeclaredFormActions", () => {
  it("yields a plain @ui.form.action as withData:false and skips data fields", () => {
    const def = createFormDef(FormWithAction);
    const actions = getDeclaredFormActions(def);

    // The `username` data field declares no action and must be skipped.
    expect(actions).toEqual([{ id: "resend", withData: false }]);
  });

  // WHY: only the top fields were read, so the button of a section was an `unsupported-action`.
  it("reads the actions inside sections, of a recursive type once", () => {
    const def = createFormDef(SectionActionsForm);
    expect(def.fields.map((f) => f.path)).toEqual(["contact", "rows", "parent"]);
    const ids = getDeclaredFormActions(def).map(({ id }) => id);
    expect(new Set(ids)).toEqual(new Set(["resend", "call"]));
    expect(getDeclaredFormAction(def, "call")).toEqual({ id: "call", withData: false });
  });
});
