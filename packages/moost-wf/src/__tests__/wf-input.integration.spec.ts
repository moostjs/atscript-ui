import { getMoostMate } from "moost";
import { describe, expect, it } from "vite-plus/test";

import { WfInput } from "../wf-io/wf-input.decorator";
import { ActionForm, NormalizedForm, WithDataForm } from "./fixtures/wf-forms.as";
import { stepApp } from "./step-app";

/** The errors the form comes back with; `undefined` when it is only asked for. */
function refused(answer: Record<string, any>): Record<string, string> | undefined {
  expect(answer.finished).toBeUndefined();
  return answer.inputRequired.context.errors;
}

// WHY: `validated` makes a global validation pipe leave the parameter alone, so what `@WfInput` lets
// through unchecked reaches the step unchecked.
describe("@WfInput() checks and normalizes all that reaches a step", () => {
  it.each([undefined, { pass: true }])("%o marks its parameter as validated", (opts) => {
    class Steps {
      step() {}
    }
    WfInput(opts)(Steps.prototype, "step", 0);
    expect(getMoostMate().read(Steps.prototype, "step")?.params[0]).toMatchObject({
      validated: true,
    });
  });

  describe("a submit", async () => {
    const { got, send, start } = await stepApp("submit", [{ form: NormalizedForm }]);
    const filled = { login: " Ann ", code: " AB ", isAdmin: true };

    it("is normalized, without unknown properties", async () => {
      expect((await send({ formData: filled })).finished).toBe(true);
      expect(got).toEqual([{ login: "ann", code: "AB" }]);
    });

    it("so is input that comes with the start", async () => {
      got.length = 0;
      expect((await start({ formData: filled })).finished).toBe(true);
      expect(got).toEqual([{ login: "ann", code: "AB" }]);
    });

    it("is refused when it is wrong, also with the start", async () => {
      const formData = { login: " ab " };
      expect(refused(await send({ formData }))).toHaveProperty("login");
      expect(refused(await start({ formData }))).toHaveProperty("login");
      expect(got).toEqual([]);
    });

    it.each([[null], [[]], [["ann"]], ["ann"], [5], [true]])(
      "the form data %j is refused",
      async (formData) => {
        expect(refused(await send({ formData }))).toHaveProperty("__form");
        expect(got).toEqual([]);
      },
    );

    it.each([[undefined], [null], [[{ login: "ann" }]], ["ann"], [5], [{ login: "ann" }], [{}]])(
      "the input %j holds no form data: the step asks for it",
      async (input) => {
        expect(refused(await send(input))).toBeUndefined();
        expect(got).toEqual([]);
      },
    );

    it.each([["delete"], [""], [null], [5], [["delete"]], [{}]])(
      "an action the form does not have (%j) is refused",
      async (action) => {
        const errors = refused(await send({ action, formData: { login: "ann" } }));
        expect(errors!.__form).toContain("is not supported");
        expect(got).toEqual([]);
      },
    );
  });

  it("the next step of the same request does not get the input: it asks for its own", async () => {
    const { got, send } = await stepApp("two", [{ form: NormalizedForm }, { form: WithDataForm }]);
    const answer = await send({ formData: { login: "ann", code: "AB" } });
    expect(refused(answer)).toBeUndefined();
    expect(got).toEqual([{ login: "ann", code: "AB" }]);
  });

  describe("an action with data", async () => {
    const { got, send } = await stepApp("with-data", [{ form: WithDataForm }]);

    it("gets what is known of it", async () => {
      await send({ action: "saveDraft", formData: { code: "", isAdmin: true, saveDraft: 1 } });
      expect(got).toEqual([{ code: "" }]);
    });

    it.each([[undefined], [null], [""], [false], [[]], [5], [{ code: 5 }]])(
      "the form data %j is refused",
      async (formData) => {
        expect(refused(await send({ action: "saveDraft", formData }))).toBeDefined();
        expect(got).toEqual([]);
      },
    );
  });

  describe.each([
    ["without `pass`", "no-data", undefined],
    ["with `pass`", "no-data-pass", { pass: true }],
  ])("an action without data, %s", async (_, id, opts) => {
    const { got, send } = await stepApp(id, [{ form: ActionForm, opts }]);

    it("runs the step with nothing, or is refused", async () => {
      const answer = await send({ action: "resend" });
      if (!opts) expect(refused(answer)).toHaveProperty("__form");
      expect(got).toEqual(opts ? [undefined] : []);
    });

    it.each([[{ code: "1" }], [null], [[]], [""]])(
      "is refused with %j next to it",
      async (formData) => {
        expect(refused(await send({ action: "resend", formData }))).toHaveProperty("__form");
        expect(got).toEqual([]);
      },
    );

    it("a submit is checked as without the option", async () => {
      expect(refused(await send({ formData: { code: 5 } }))).toHaveProperty("code");
      expect(refused(await send({}))).toBeUndefined();
      expect(got).toEqual([]);
    });
  });
});
