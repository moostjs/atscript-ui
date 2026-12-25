import { createFormData } from "@atscript/ui";
import {
  EncapsulatedStateStrategy,
  MoostWf,
  Step,
  Workflow,
  WorkflowSchema,
} from "@moostjs/event-wf";
import { createHttpApp } from "@wooksjs/event-http";
import { Controller, getMoostMate, Moost } from "moost";
import { beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";

import { handleAsOutletRequest } from "../handle";
import { createAsHttpOutlet } from "../outlet";
import { WfInput } from "../wf-io/wf-input.decorator";
import { DraftForm } from "./fixtures/wf-forms.as";

/** What a new form sends when the user typed the street and added a row and a tag. */
const halfFilled = {
  street: "3 Park",
  city: "",
  zip: "",
  email: "",
  nickname: "",
  size: "s",
  contact: { name: "" },
  rows: [{ title: "" }, { title: "Desk", amount: null }],
  tags: [""],
  spot: [null, null],
};

describe("the draft of a half-filled form", () => {
  const http = createHttpApp();
  let got: unknown[] = [];

  class DraftWorkflow {
    flow() {}
    ask(input: unknown) {
      got.push(input);
    }
  }
  // By hand: the test build has no decorators.
  const proto = DraftWorkflow.prototype;
  const decorate = (key: "flow" | "ask", ...decorators: MethodDecorator[]) => {
    const descriptor = Object.getOwnPropertyDescriptor(proto, key)!;
    for (const decorator of decorators) decorator(proto, key, descriptor);
  };
  decorate(
    "flow",
    WorkflowSchema(["ask"]) as MethodDecorator,
    Workflow("draft") as MethodDecorator,
  );
  getMoostMate().set({ target: proto, propKey: "ask", index: 0 }, "type", DraftForm as never);
  WfInput()(proto, "ask", 0);
  decorate("ask", Step("ask") as MethodDecorator);
  Controller()(DraftWorkflow);

  beforeAll(async () => {
    const app = new Moost();
    const moostWf = new MoostWf();
    app.adapter(moostWf);
    app.registerControllers(DraftWorkflow);
    await app.init();
    const wf = moostWf.getWfApp();
    http.post("/wf", () =>
      handleAsOutletRequest(
        {
          state: new EncapsulatedStateStrategy({ secret: Buffer.alloc(32, 1) }),
          outlets: [createAsHttpOutlet()],
          token: { read: ["body"], write: "body", name: "wfs" },
        },
        {
          start: (schemaId, context, opts) => wf.start(schemaId, context as never, opts as never),
          resume: (s, opts) => wf.resume(s as never, opts as never),
          resolveSchemaId: (id, opts) => wf.resolveSchemaId(id, opts as never),
        },
      ),
    );
  });

  beforeEach(() => {
    got = [];
  });

  async function post(body: Record<string, unknown>) {
    const res = (await http.request("/wf", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }))!;
    return (await res.json()) as Record<string, any>;
  }

  async function send(input: Record<string, unknown>) {
    const { wfs } = await post({ wfid: "draft" });
    return post({ wfs, input });
  }

  it("the step gets it as it was sent", async () => {
    const answer = await send({ action: "saveDraft", formData: halfFilled });
    expect(answer.inputRequired?.context.errors).toBeUndefined();
    expect(answer.error).toBeUndefined();
    expect(got).toEqual([halfFilled]);
  });

  it("so does the one of an untouched form", async () => {
    const formData = JSON.parse(JSON.stringify(createFormData(DraftForm).value));
    expect(formData).toMatchObject({ street: "", rows: [], spot: [null, null] });
    const answer = await send({ action: "saveDraft", formData });
    expect(answer.inputRequired?.context.errors).toBeUndefined();
    expect(got).toEqual([formData]);
  });

  it("a filled value that is wrong is still an error", async () => {
    const answer = await send({
      action: "saveDraft",
      formData: {
        ...halfFilled,
        zip: "12",
        nickname: "a",
        contact: { name: "Al" },
        rows: [{ title: 5 }],
        spot: ["", null],
      },
    });
    expect(Object.keys(answer.inputRequired.context.errors).toSorted()).toEqual([
      "contact.name",
      "nickname",
      "rows.0.title",
      "spot.0",
      "zip",
    ]);
    expect(got).toEqual([]);
  });

  it("a submit of the same data is refused", async () => {
    const answer = await send({ formData: halfFilled });
    expect(Object.keys(answer.inputRequired.context.errors)).toEqual(
      expect.arrayContaining(["city", "zip", "email", "nickname", "floor", "contact.name"]),
    );
    expect(got).toEqual([]);
  });
});
