// A server that knows none of the passkeys: it refuses each answer and sends the
// same form back with a new challenge, as a real one has to. It never signs in.
import { randomBytes } from "node:crypto";
import { Controller } from "moost";
import { Workflow, Step, WorkflowSchema, WorkflowParam } from "@moostjs/event-wf";
import { useAtscriptWf } from "@atscript/moost-wf";
import { PasskeyRefusedForm } from "../forms/passkey-refused-form.as";

interface Ctx {
  passkey?: { kind: "login"; options: { challenge: string; userVerification: string } };
}

@Controller()
export class WfPasskeyRefusedDemoWorkflow {
  @Workflow("wf-demo/passkey-refused")
  @WorkflowSchema<Ctx>([{ id: "wfd-passkey-refused" }])
  flow() {}

  @Step("wfd-passkey-refused")
  run(@WorkflowParam("context") ctx: Ctx) {
    const wf = useAtscriptWf(PasskeyRefusedForm);
    const isAnswer = wf.resolveAction() === "passkey";
    const challenge = randomBytes(16).toString("base64url");
    ctx.passkey = { kind: "login", options: { challenge, userVerification: "required" } };
    throw wf.requireInput(
      isAnswer ? { errors: { passkey: "We do not know this passkey." } } : undefined,
    );
  }
}
