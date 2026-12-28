import { describe, expect, it, vi } from "vitest";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import { createAppTexts } from "../locale";
import { createWfSession, type WfFormError } from "./session";
import { flushPromises, form, startSession } from "../__tests__/wf-helpers";

const NO_ANSWER = AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT;
const noAnswer = () => Promise.reject(new TypeError("Failed to fetch"));

/** An answer with this status; `body` as JSON, without one the page of a proxy. */
const says = (status: number, body?: object, headers?: Record<string, string>) => () =>
  Promise.resolve(
    new Response(body ? JSON.stringify(body) : "<html><h1>Bad Gateway</h1></html>", {
      status,
      headers: { "Content-Type": body ? "application/json" : "text/html", ...headers },
    }),
  );
const login = async () => {
  const { status, body } = await form("a");
  return says(status, body as object)();
};

/** What the form says when the first request goes so, in an app with these texts of its own. */
async function said(request: () => Promise<unknown>, own: Record<string, string> = {}) {
  const { texts } = createAppTexts({ locale: () => "de", translate: (id) => own[id] ?? id });
  const { wf } = createWfSession(
    { path: "/wf", name: "flow", fetch: vi.fn(request) as unknown as typeof fetch },
    { texts },
  );
  await wf.start();
  return (wf.error.value as WfFormError | null)?.message;
}

describe("createWfSession without an answer", () => {
  it("the first request: says so, and Retry starts the workflow once", async () => {
    const fetch = vi.fn().mockImplementationOnce(noAnswer).mockImplementation(login);
    const { result } = startSession({ path: "/wf", name: "flow", fetch });
    await flushPromises();
    expect(result.error.value).toEqual({ message: NO_ANSWER });
    expect([result.loading.value, result.formDef.value]).toEqual([false, null]);
    await result.retry();
    expect([result.error.value, result.formDef.value?.fields.length]).toEqual([null, 2]);
    expect(fetch.mock.calls.map(([, init]) => JSON.parse(init.body))).toEqual([
      { wfid: "flow" },
      { wfid: "flow" },
    ]);
  });

  it.each([502, 503, 504])(
    "a %i of a proxy is none either, and keeps its status",
    async (status) => {
      const fetch = vi.fn().mockImplementationOnce(login).mockImplementation(says(status));
      const { result } = startSession({ path: "/wf", name: "flow", fetch, autoStart: false });
      await result.start();
      const typed = result.formDef.value;
      expect(typed).not.toBeNull();
      await result.submit({ username: "ann" });
      expect(result.error.value).toEqual({ message: NO_ANSWER, status });
      expect([result.formDef.value, result.token.value]).toEqual([typed, "a"]);
    },
  );

  it("a server that has words, or says when to come again, is there", async () => {
    const { UI_WF_STATUS_500, UI_WF_STATUS_503 } = AS_UI_MESSAGES;
    expect(await said(says(503, { message: "Closed until 8" }))).toBe("Closed until 8");
    expect(await said(says(502, { error: "No bank" }))).toBe("No bank");
    expect(await said(says(502, { message: "", error: "No bank" }))).toBe("No bank");
    expect(await said(says(502, { message: "" }))).toBe(NO_ANSWER);
    expect(await said(says(503, undefined, { "Retry-After": "30" }))).toBe(UI_WF_STATUS_503);
    const errors = [{ path: "", params: { retryAfter: 30 } }];
    expect(await said(says(503, { errors }))).toBe(UI_WF_STATUS_503);
    expect(await said(says(500))).toBe(UI_WF_STATUS_500);
  });

  it("an app that has translated an older text reads no English", async () => {
    const older = { UI_WF_NETWORK_ERROR: "Netzwerkfehler" };
    const ofStatus = { UI_WF_STATUS_502: "Server nicht erreichbar" };
    const own = { UI_OFFLINE_NOT_SENT: "Keine Antwort" };
    expect(await said(noAnswer, older)).toBe("Netzwerkfehler");
    expect(await said(says(502), older)).toBe("Netzwerkfehler");
    expect(await said(noAnswer, { ...older, ...own })).toBe("Keine Antwort");
    expect(await said(says(502), ofStatus)).toBe("Server nicht erreichbar");
    expect(await said(says(502), { ...older, ...ofStatus })).toBe("Netzwerkfehler");
    expect(await said(says(504), ofStatus)).toBe(NO_ANSWER);
    expect(await said(says(502), { ...ofStatus, ...own })).toBe("Keine Antwort");
  });

  it("an error that is not about the network keeps its own words", async () => {
    const fails = (error: unknown) => said(() => Promise.reject(error));
    expect(await fails(new Error("No access token"))).toBe("No access token");
    expect(await fails(new TypeError("x is not a function"))).toBe("x is not a function");
    // Unless it says by its name that no answer came.
    const named = Object.assign(new Error("Not sent"), { name: "TransportError" });
    expect(await fails(named)).toBe(NO_ANSWER);
    expect(await fails(Object.assign(named, { status: 418 }))).toBe("Not sent");
    // Nothing to read in it.
    expect(await fails(new Error(""))).toBe(AS_UI_MESSAGES.UI_WF_NETWORK_ERROR);
    expect(await fails("no")).toBe(AS_UI_MESSAGES.UI_WF_NETWORK_ERROR);
    expect(await said(says(200))).toBe(AS_UI_MESSAGES.UI_WF_UNEXPECTED_FORMAT);
  });
});
