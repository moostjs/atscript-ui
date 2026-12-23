import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getUiTexts } from "@atscript/ui";
import { createWfSession, type UseWfFormOptions } from "./session";
import { flushPromises, mockFinished, mockInputRequired } from "../__tests__/wf-helpers";

// Why: a framework may stop and start a mounted unit (React: StrictMode at every
// mount, `<Activity>`), and a second start request spends a single-use token twice.

const KEY = "wf:/invite:users/invite";

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, "", "/invite?wfs=link");
});

afterEach(() => {
  vi.useRealTimers();
  history.replaceState(null, "", "/");
});

/**
 * A server whose tokens work once: a request spends its token (body, else
 * cookie) on arrival, whether or not the client still waits for the answer.
 */
async function singleUseServer() {
  const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
  const valid = new Set(["link"]);
  const spent: (string | undefined)[] = [];
  let cookie: string | undefined;
  const fetch = vi.fn((_url: string, init: RequestInit) => {
    const cookies = init.credentials === "include";
    const sent = JSON.parse(init.body as string) as { wfs?: string };
    const token = sent.wfs ?? (cookies ? cookie : undefined);
    spent.push(token);
    const ok = token === undefined || valid.delete(token);
    const next = `run-${spent.length}`;
    if (ok) valid.add(next);
    return new Promise<Response>((resolve, reject) => {
      init.signal!.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
      setTimeout(() => {
        if (init.signal!.aborted) return;
        if (ok && cookies) cookie = next;
        const { wfs: _, ...form } = mockInputRequired(LoginForm);
        const body = ok ? (cookies ? form : { ...form, wfs: next }) : { message: "Gone" };
        resolve({ ok, status: ok ? 200 : 410, json: async () => body } as Response);
      });
    });
  });
  return { fetch: fetch as unknown as typeof globalThis.fetch, spent };
}

/** Requests the spec answers itself; `heedsAbort: false`: the answer comes through an abort. */
function manualServer({ heedsAbort = true } = {}) {
  const requests: { signal: AbortSignal; answer: (body: unknown) => void; fail: () => void }[] = [];
  const fetch = (_url: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      const signal = init.signal!;
      if (heedsAbort) {
        signal.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }
      requests.push({
        signal,
        answer: (body) => resolve({ ok: true, status: 200, json: async () => body } as Response),
        fail: () => reject(new Error("offline")),
      });
    });
  return { fetch: fetch as unknown as typeof globalThis.fetch, requests };
}

function sessionOf(options: Partial<UseWfFormOptions>) {
  return createWfSession(
    { path: "/api/wf", name: "users/invite", ...options },
    { texts: getUiTexts() },
  );
}

async function form() {
  return mockInputRequired((await import("../__tests__/fixtures/login-form.as")).LoginForm);
}

describe("createWfSession — a stop directly followed by a start", () => {
  it.each<[string, Partial<UseWfFormOptions>]>([
    ["body", { initialToken: "link" }],
    ["cookie", { initialToken: "link", tokenTransport: "cookie" }],
    ["query", { tokenTransport: "query" }],
    ["persistToken", { initialToken: "link", persistToken: "session" }],
  ])("%s: spends a single-use token once, and the run goes on", async (name, options) => {
    const server = await singleUseServer();
    const session = sessionOf({ ...options, fetch: server.fetch });

    session.start()();
    session.start();
    await flushPromises();
    await flushPromises();

    expect(server.spent).toEqual(["link"]);
    expect(session.wf.error.value).toBeNull();
    expect(session.wf.formDef.value).not.toBeNull();
    if (name === "persistToken") {
      expect(JSON.parse(sessionStorage.getItem(KEY)!)).toEqual({ link: "link", token: "run-1" });
    }

    await session.wf.submit({ username: "a" });
    expect(server.spent).toEqual(["link", "run-1"]);
    expect(session.wf.error.value).toBeNull();
  });

  it("keeps the submit in flight, too", async () => {
    const { fetch, requests } = manualServer();
    const session = sessionOf({ fetch });
    const stop = session.start();
    requests[0]!.answer(await form());
    await flushPromises();
    void session.wf.submit({});
    stop();
    session.start();
    await flushPromises();
    expect(requests).toHaveLength(2);
    expect(requests[1]!.signal.aborted).toBe(false);
  });
});

describe("createWfSession — a start after a stop", () => {
  it("sends nothing until started; a stop aborts, and the unanswered request goes out again", async () => {
    const { fetch, requests } = manualServer();
    const session = sessionOf({ fetch });
    expect(requests).toHaveLength(0);
    session.start()();
    await flushPromises();
    expect(requests.map((r) => r.signal.aborted)).toEqual([true]);

    const stop = session.start();
    expect(requests.map((r) => r.signal.aborted)).toEqual([true, false]);
    requests[1]!.answer(await form());
    await flushPromises();
    expect(session.wf.formDef.value).not.toBeNull();

    stop();
    await flushPromises();
    session.start();
    await flushPromises();
    expect(requests).toHaveLength(2);
  });

  it.each<[string, (request: ReturnType<typeof manualServer>["requests"][0]) => void]>([
    ["a finish", (r) => r.answer(mockFinished())],
    ["an answer with an error", (r) => r.answer({ error: "No" })],
    ["a network error", (r) => r.fail()],
  ])("sends nothing after %s", async (_, settle) => {
    const { fetch, requests } = manualServer();
    const session = sessionOf({ fetch });
    const stop = session.start();
    settle(requests[0]!);
    await flushPromises();
    stop();
    await flushPromises();
    session.start();
    await flushPromises();
    expect(requests).toHaveLength(1);
  });

  it("sends nothing when a later request was aborted: the form is there", async () => {
    const { fetch, requests } = manualServer();
    const session = sessionOf({ fetch });
    const stop = session.start();
    requests[0]!.answer(await form());
    await flushPromises();
    void session.wf.submit({});
    stop();
    await flushPromises();
    expect(requests[1]!.signal.aborted).toBe(true);
    session.start();
    await flushPromises();
    expect(requests).toHaveLength(2);
  });

  it("an answer that comes through the abort counts: it shows, and nothing goes out", async () => {
    const { fetch, requests } = manualServer({ heedsAbort: false });
    const session = sessionOf({ fetch });
    session.start()();
    await flushPromises();
    expect(requests[0]!.signal.aborted).toBe(true);
    requests[0]!.answer(mockFinished());
    await flushPromises();
    session.start();
    await flushPromises();
    expect(session.wf.finished.value).toBe(true);
    expect(requests).toHaveLength(1);
  });

  // The cookie of a request the server has begun to answer is spent: a start waits for it.
  it("cookie: starts that wait for the aborted request send one request, or none after its answer", async () => {
    for (const answered of [false, true]) {
      const { fetch, requests } = manualServer({ heedsAbort: false });
      const session = sessionOf({ fetch, tokenTransport: "cookie" });
      for (let i = 0; i < 3; i++) {
        session.start()();
        await flushPromises();
      }
      session.start();
      expect(requests).toHaveLength(1);
      if (answered) requests[0]!.answer(await form());
      else requests[0]!.fail();
      await flushPromises();
      expect(requests).toHaveLength(answered ? 1 : 2);
      expect(session.wf.formDef.value !== null).toBe(answered);
    }
  });

  it("cookie: a start that still waits when it is stopped sends nothing", async () => {
    const { fetch, requests } = manualServer({ heedsAbort: false });
    const session = sessionOf({ fetch, tokenTransport: "cookie" });
    session.start()();
    await flushPromises();
    session.start()();
    requests[0]!.fail();
    await flushPromises();
    expect(requests).toHaveLength(1);
    session.start();
    expect(requests).toHaveLength(2);
  });

  // WHY: the page was gone, and its `onLinkUsed` took the user back from the next one.
  it.each<[string, "stop" | "abort"]>([
    ["a stop", "stop"],
    ["an abort", "abort"],
  ])("the link is not reported as used after %s, but with the next start", async (_, end) => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    let arrived!: () => void;
    const answered = {
      ok: true,
      status: 200,
      // The answer has begun when the page goes.
      json: () => new Promise((resolve) => (arrived = () => resolve(mockInputRequired(LoginForm)))),
    };
    const onLinkUsed = vi.fn();
    const session = sessionOf({
      fetch: vi.fn(async () => answered as Response),
      initialToken: "link",
      persistToken: "session",
      onLinkUsed,
    });
    const stop = session.start();
    await flushPromises();
    if (end === "stop") stop();
    else session.abort();
    await flushPromises();
    arrived();
    await flushPromises();
    expect(onLinkUsed).not.toHaveBeenCalled();

    session.start();
    await flushPromises();
    expect(session.wf.formDef.value).not.toBeNull();
    expect(onLinkUsed).toHaveBeenCalledOnce();
  });

  it("a stop leaves no timer, and `abort` aborts at once", () => {
    vi.useFakeTimers();
    const { fetch, requests } = manualServer();
    const session = sessionOf({ fetch });
    session.start()();
    expect(vi.getTimerCount()).toBe(0);
    session.abort();
    expect(requests[0]!.signal.aborted).toBe(true);
  });
});
