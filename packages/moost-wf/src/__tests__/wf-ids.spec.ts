import {
  EncapsulatedStateStrategy,
  HandleStateStrategy,
  normalizeWfId,
  type WfState,
} from "@moostjs/event-wf";
import { createHttpApp } from "@wooksjs/event-http";
import { createWfApp } from "@wooksjs/event-wf";
import { beforeAll, describe, expect, it } from "vite-plus/test";

import { handleAsOutletRequest } from "../handle";
import { createAsHttpOutlet } from "../outlet";
import type { AsWfStore } from "../store/wf-store";
import { useAtscriptWf } from "../wf-io/use-atscript-wf";
import { I18nForm } from "./fixtures/wf-forms.as";
import { setupStore } from "./helpers";

// Moost registers the workflows of a controller with a leading slash. An app spells them without
// one, and so are those of the rows that were stored before.
describe("a workflow id with and without a leading slash", () => {
  const http = createHttpApp();
  const wf = createWfApp<Record<string, unknown>>();
  const kept = new Set(["ids/kept"]);
  let store: AsWfStore;
  let strategy: HandleStateStrategy;

  beforeAll(async () => {
    store = (await setupStore()).store;
    strategy = new HandleStateStrategy({ store, hashHandles: true });
    wf.step("ids-ask", { handler: () => void useAtscriptWf(I18nForm).resolveInput() });
    wf.flow("/ids/kept", ["ids-ask"]);
    wf.flow("/ids/other", ["ids-ask"]);
    http.post("/wf", () =>
      handleAsOutletRequest(
        {
          allow: ["ids/kept", "ids/other"],
          state: {
            strategies: {
              handle: strategy,
              encapsulated: new EncapsulatedStateStrategy({ secret: Buffer.alloc(32, 1) }),
            },
            // As `docs/workflows/state-persistence.md` has it.
            default: (_wfid, flowId) =>
              kept.has(normalizeWfId(flowId)) ? "handle" : "encapsulated",
          },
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

  async function post(body: Record<string, unknown>) {
    const res = (await http.request("/wf", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }))!;
    return (await res.json()) as Record<string, unknown>;
  }

  it.each(["ids/kept", "/ids/kept"])("%s is kept in the store", async (wfid) => {
    const { wfs } = await post({ wfid });
    expect(wfs).toMatch(/^handle\./);
    const state = await strategy.retrieve((wfs as string).slice("handle.".length));
    expect(normalizeWfId(state!.schemaId)).toBe("ids/kept");
  });

  it.each(["ids/other", "/ids/other"])("%s is not", async (wfid) => {
    expect((await post({ wfid })).wfs).toMatch(/^encapsulated\./);
  });

  it.each(["ids/kept", "/ids/kept"])(
    "a row stored as %s resumes and finishes",
    async (schemaId) => {
      const handle = await strategy.persist({ schemaId, context: {}, indexes: [0] } as WfState);
      const answer = await post({ wfs: `handle.${handle}`, input: { formData: { name: "Ann" } } });
      expect(answer.finished).toBe(true);
    },
  );
});
