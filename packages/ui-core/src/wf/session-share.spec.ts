import { getUiTexts } from "@atscript/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "../__tests__/fixtures/login-form.as";
import { flushPromises, mockFinished, mockInputRequired } from "../__tests__/wf-helpers";
import { createWfSession, type UseWfFormOptions } from "./session";

const opened: Array<() => void> = [];
afterEach(async () => {
  for (const abort of opened.splice(0)) abort();
  await flushPromises();
  sessionStorage.clear();
  vi.unstubAllGlobals();
});

/** Answers by hand, in any order; an abort rejects the request. */
function manualServer() {
  const requests: Array<{
    body: Record<string, unknown>;
    signal: AbortSignal;
    answer: (body: unknown, status?: number) => Promise<void>;
  }> = [];
  const fetch = ((_url: string, { signal, body }: { signal: AbortSignal; body: string }) =>
    new Promise((resolve, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      requests.push({
        body: JSON.parse(body) as Record<string, unknown>,
        signal,
        answer: (data, status = 200) => {
          resolve({ ok: status < 400, status, json: async () => data } as Response);
          return flushPromises();
        },
      });
    })) as unknown as typeof globalThis.fetch;
  return { fetch, requests };
}

function open(options: Partial<UseWfFormOptions>) {
  const session = createWfSession(
    { path: "/api/wf", name: "users/invite", initialToken: "link", ...options },
    { texts: getUiTexts() },
  );
  const stop = session.start();
  opened.push(session.abort);
  return { ...session, stop };
}

const form = () =>
  mockInputRequired(LoginForm, { token: "link", context: { who: { name: "Ann" } } });
const gone = { message: "Invalid or expired workflow state", code: "WF_EXPIRED" };

describe("one start for two forms that ask the same at the same time", () => {
  it.each<[string, Partial<UseWfFormOptions>, Partial<UseWfFormOptions>?]>([
    ["a link", {}],
    ["a saved run", { persistToken: "session" }],
    ["a link, with cookie transport", { tokenTransport: "cookie" }],
    ["the cookie", { tokenTransport: "cookie", initialToken: undefined }],
    ["a link, the first form with an input", {}, { input: { plan: "b" } }],
  ])("%s: the form that takes over has the answer", async (_, options, ofFirst = {}) => {
    const { fetch, requests } = manualServer();
    const first = open({ ...options, ...ofFirst, fetch });
    first.stop();
    const second = open({ ...options, fetch });
    await flushPromises();
    expect(requests).toHaveLength(1);
    expect(requests[0]!.signal.aborted).toBe(false);
    await requests[0]!.answer(form());
    expect(second.wf.formDef.value).not.toBeNull();
    expect(second.wf.error.value).toBeNull();
    expect(second.wf.loading.value).toBe(false);
  });

  it("both stay: each has data of its own, and one that leaves takes nothing from the other", async () => {
    const { fetch, requests } = manualServer();
    const [first, second] = [open({ fetch }), open({ fetch })];
    first.abort();
    await flushPromises();
    const third = open({ fetch });
    await requests[0]!.answer(form());
    expect(requests).toHaveLength(1);
    const who = [second, third].map(({ wf }) => wf.formContext.value.who);
    expect(who).toEqual([{ name: "Ann" }, { name: "Ann" }]);
    expect(who[0]).not.toBe(who[1]);
  });

  it("a finish is told to both", async () => {
    const { fetch, requests } = manualServer();
    const forms = [open({ fetch }), open({ fetch })];
    await requests[0]!.answer(mockFinished());
    expect(forms.map(({ wf }) => wf.finished.value)).toEqual([true, true]);
  });

  it("a link that is dead is dead for the second form, too: no 'try again'", async () => {
    const { fetch, requests } = manualServer();
    const options = { fetch, persistToken: "session" as const };
    open(options).stop();
    const second = open(options);
    await requests[0]!.answer(gone, 410);
    expect(requests).toHaveLength(1);
    expect(second.wf.expired.value).toBe(true);
  });

  it("a 410 that may be of a request before the page's reload is not final for the second form", async () => {
    const { fetch, requests } = manualServer();
    sessionStorage.setItem("run", JSON.stringify({ link: "link", token: "link", pending: true }));
    const options = { fetch, persistToken: "session" as const, persistTokenKey: "run" };
    open(options).stop();
    const second = open(options);
    await requests[0]!.answer(gone, 410);
    expect(second.wf.expired.value).toBe(false);
    expect(second.wf.error.value).toMatchObject({ status: 410 });
  });
});

describe("what is asked anew", () => {
  it("a start after the answer", async () => {
    const { fetch, requests } = manualServer();
    open({ fetch }).stop();
    open({ fetch });
    await requests[0]!.answer(form());
    open({ fetch });
    expect(requests).toHaveLength(2);
  });

  it("a start after the form was left: its request is aborted", async () => {
    const { fetch, requests } = manualServer();
    open({ fetch }).stop();
    await flushPromises();
    expect(requests[0]!.signal.aborted).toBe(true);
    const back = open({ fetch });
    expect(requests).toHaveLength(2);
    await requests[1]!.answer(form());
    expect(back.wf.formDef.value).not.toBeNull();
  });

  it.each<[string, Partial<UseWfFormOptions>]>([
    ["another link", { initialToken: "other" }],
    ["another workflow", { name: "auth/login" }],
    ["another endpoint", { path: "/api/other" }],
    ["another user", { fetchOptions: { headers: { Authorization: "Bearer b" } } }],
  ])("%s", (_, options) => {
    const { fetch, requests } = manualServer();
    open({ fetch });
    open({ fetch, ...options });
    expect(requests).toHaveLength(2);
  });

  it("the cookie's run with another input: it may be a new run, and its start data goes out", () => {
    const { fetch, requests } = manualServer();
    const cookie = { fetch, tokenTransport: "cookie", initialToken: undefined } as const;
    open(cookie);
    open({ ...cookie, input: { plan: "b" } });
    expect(requests).toHaveLength(2);
  });

  it("a run without a token: each form has a run of its own", () => {
    const { fetch, requests } = manualServer();
    open({ fetch, initialToken: undefined });
    open({ fetch, initialToken: undefined });
    expect(requests).toHaveLength(2);
  });

  it("the cookie's run with another `fetch`: it may be of another server", () => {
    const servers = [manualServer(), manualServer()];
    for (const { fetch } of servers) {
      open({ fetch, tokenTransport: "cookie", initialToken: undefined });
    }
    expect(servers.map(({ requests }) => requests.length)).toEqual([1, 1]);
  });

  it("on a server, where the users are many", () => {
    const { fetch, requests } = manualServer();
    vi.stubGlobal("window", undefined);
    open({ fetch });
    open({ fetch });
    expect(requests).toHaveLength(2);
  });

  it("a submit", async () => {
    const { fetch, requests } = manualServer();
    const forms = [open({ fetch }), open({ fetch })];
    await requests[0]!.answer(form());
    for (const { wf } of forms) void wf.submit({ username: "a" });
    expect(requests).toHaveLength(3);
  });
});
