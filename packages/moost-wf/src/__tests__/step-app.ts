import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  EncapsulatedStateStrategy,
  MoostWf,
  Step,
  Workflow,
  WorkflowSchema,
} from "@moostjs/event-wf";
import { createHttpApp } from "@wooksjs/event-http";
import { Controller, definePipeFn, getMoostMate, Moost, TPipePriority } from "moost";

import { handleAsOutletRequest } from "../handle";
import { createAsHttpOutlet } from "../outlet";
import { WfInput } from "../wf-io/wf-input.decorator";

/** The global pipe of `@atscript/moost-validator`: by the full type, but for a validated parameter. */
const validatorPipe = definePipeFn((value, metas) => {
  const meta = metas?.targetMeta as
    | { type?: TAtscriptAnnotatedType; optional?: boolean; validated?: boolean }
    | undefined;
  if (meta?.validated || (meta?.optional && value === undefined)) return value;
  if (typeof meta?.type?.validator === "function") meta.type.validator().validate(value);
  return value;
}, TPipePriority.VALIDATE);

/**
 * A Moost app behind HTTP with the workflow `id`: each of `steps` takes its form with `@WfInput`.
 * `got`: what the steps were run with.
 */
export async function stepApp(
  id: string,
  steps: { form: TAtscriptAnnotatedType; opts?: Parameters<typeof WfInput>[0] }[],
) {
  const got: unknown[] = [];
  class StepsWorkflow {
    [key: string]: (input?: unknown) => void;
    flow() {}
  }
  // By hand: the test build has no decorators.
  const proto = StepsWorkflow.prototype;
  const decorate = (key: string, ...decorators: MethodDecorator[]) => {
    const descriptor = Object.getOwnPropertyDescriptor(proto, key)!;
    for (const decorator of decorators) decorator(proto, key, descriptor);
  };
  const names = steps.map((_, i) => `${id}-${i}`);
  decorate("flow", WorkflowSchema(names) as MethodDecorator, Workflow(id) as MethodDecorator);
  steps.forEach(({ form, opts }, i) => {
    const key = `step${i}`;
    proto[key] = (input) => void got.push(input);
    getMoostMate().set({ target: proto, propKey: key, index: 0 }, "type", form as never);
    WfInput(opts)(proto, key, 0);
    decorate(key, Step(names[i]!) as MethodDecorator);
  });
  Controller()(StepsWorkflow);

  const app = new Moost();
  const moostWf = new MoostWf();
  app.adapter(moostWf);
  app.applyGlobalPipes(validatorPipe);
  app.registerControllers(StepsWorkflow);
  await app.init();
  const wf = moostWf.getWfApp();
  const http = createHttpApp();
  http.post(`/${id}`, () =>
    handleAsOutletRequest(
      {
        state: new EncapsulatedStateStrategy({ secret: Buffer.alloc(32, 1) }),
        outlets: [createAsHttpOutlet()],
        token: { read: ["body"], write: "body", name: "wfs" },
      },
      {
        start: (schemaId, context, opts) => wf.start(schemaId, context as never, opts as never),
        resume: (s, opts) => wf.resume(s as never, opts as never),
        resolveSchemaId: (wfid, opts) => wf.resolveSchemaId(wfid, opts as never),
      },
    ),
  );

  async function post(body: Record<string, unknown>) {
    const res = (await http.request(`/${id}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }))!;
    return (await res.json()) as Record<string, any>;
  }

  return {
    got,
    /** Starts a run, with `input` if there is one. */
    start: (input?: unknown) => post({ wfid: id, input }),
    /** Sends `input` to the first step of a new run, which has asked for it. */
    send: async (input: unknown) => {
      const { wfs } = await post({ wfid: id });
      got.length = 0;
      return post({ wfs, input });
    },
  };
}
