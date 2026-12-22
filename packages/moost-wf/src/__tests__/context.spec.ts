import { defineAnnotatedType } from "@atscript/typescript/utils";
import { createFormDef, getDeclaredFormActions } from "@atscript/ui";
import { describe, expect, it } from "vitest";
import { extractPassContext, getFormActions } from "../wf-io/context";
import { objectType, phantomProp, stringProp } from "./helpers";

describe("extractPassContext", () => {
  it("extracts whitelisted keys from workflow context", async () => {
    const { ContextPassForm } = await import("./fixtures/wf-forms.as");
    const wfContext = {
      email: "alice@example.com",
      passwordRules: ["min 8 chars"],
      internalSecret: "should-not-leak",
    };

    const result = extractPassContext(ContextPassForm, wfContext);

    expect(result).toEqual({
      email: "alice@example.com",
      passwordRules: ["min 8 chars"],
    });
    expect(result).not.toHaveProperty("internalSecret");
  });

  it("returns empty object when no @wf.context.pass declared", async () => {
    const { NoContextForm } = await import("./fixtures/wf-forms.as");
    expect(extractPassContext(NoContextForm, { email: "alice@example.com" })).toEqual({});
  });

  it("ignores context keys not present in workflow state", async () => {
    const { MissingContextForm } = await import("./fixtures/wf-forms.as");
    expect(extractPassContext(MissingContextForm, { email: "alice@example.com" })).toEqual({});
  });

  it("handles single passContext key", async () => {
    const { SingleContextForm } = await import("./fixtures/wf-forms.as");
    expect(extractPassContext(SingleContextForm, { token: "abc123" })).toEqual({ token: "abc123" });
  });
});

describe("getFormActions", () => {
  it("reads @ui.form.action fields as stateless actions", async () => {
    const { ActionForm } = await import("./fixtures/wf-forms.as");

    const { actions, actionsWithData } = getFormActions(ActionForm);
    expect(actions).toEqual(["resend", "switchMethod"]);
    expect(actionsWithData).toEqual([]);
  });

  it("reads @wf.action.withData fields", async () => {
    const { WithDataForm } = await import("./fixtures/wf-forms.as");

    const { actions, actionsWithData } = getFormActions(WithDataForm);
    expect(actions).toEqual([]);
    expect(actionsWithData).toEqual(["saveDraft"]);
  });

  it("reads mixed action types", async () => {
    const { MixedActionForm } = await import("./fixtures/wf-forms.as");

    const { actions, actionsWithData } = getFormActions(MixedActionForm);
    expect(actions).toEqual(["resend"]);
    expect(actionsWithData).toEqual(["saveDraft"]);
  });

  // As on the client (`getDeclaredFormActions`): the same-id `@ui.form.action`
  // only gives the action its link label. Read first, it refused the data.
  it("reads a field with @wf.action.withData and a same-id @ui.form.action as a withData action", async () => {
    const { LinkedWithDataForm } = await import("./fixtures/wf-forms.as");

    const { actions, actionsWithData } = getFormActions(LinkedWithDataForm);
    expect(actions).toEqual(["resend"]);
    expect(actionsWithData).toEqual(["forgotPassword"]);
  });

  it("reads @ui.form.action with string value", () => {
    const type = objectType({
      code: stringProp(),
      resendAction: phantomProp({ "ui.form.action": "resend" }),
    });

    expect(getFormActions(type).actions).toEqual(["resend"]);
  });

  // WHY: the client offers every action of the fields it renders — an un-annotated nested object
  // renders inline — while only the top-level props were read here, so the server refused them.
  it("reads the actions of nested objects, as the client offers them", async () => {
    const { NestedActionForm } = await import("./fixtures/wf-forms.as");
    const client = getDeclaredFormActions(createFormDef(NestedActionForm));
    expect(client).toEqual([
      { id: "resend", withData: false },
      { id: "saveDraft", withData: true },
    ]);
    expect(getFormActions(NestedActionForm)).toEqual({
      actions: ["resend"],
      actionsWithData: ["saveDraft"],
    });
  });

  it("leaves out the actions of a navigation field: related rows, not the form's own", () => {
    const customer = objectType({ go: phantomProp({ "ui.form.action": "approve" }) });
    customer.metadata.set("db.rel.to" as never, true as never);
    expect(getFormActions(objectType({ name: stringProp(), customer })).actions).toEqual([]);
  });

  it("returns empty arrays for non-object types", () => {
    const type = defineAnnotatedType().designType("string").$type;
    const { actions, actionsWithData } = getFormActions(type);
    expect(actions).toEqual([]);
    expect(actionsWithData).toEqual([]);
  });

  it("returns empty arrays when no actions declared", async () => {
    const { NoActionsForm } = await import("./fixtures/wf-forms.as");
    const { actions, actionsWithData } = getFormActions(NoActionsForm);
    expect(actions).toEqual([]);
    expect(actionsWithData).toEqual([]);
  });
});
