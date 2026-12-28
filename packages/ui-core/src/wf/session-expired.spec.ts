import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getUiTexts } from "@atscript/ui";
import { watch } from "../reactivity";
import { createWfSession, type UseWfFormOptions } from "./session";
import {
  flushPromises,
  form,
  gone,
  mockFinished,
  offline,
  ofProxy,
  ok,
  server,
  type Answer,
} from "../__tests__/wf-helpers";

// Why: after a 410 the old step stayed on screen with working buttons, and with
// `persistToken` a reopened link resent the dead token instead of the link.

const KEY = "wf:/invite:users/invite";
const FRESH = { wfid: "users/invite" };
const LINK = { ...FRESH, wfs: "link" };
const savedRun = () => JSON.parse(sessionStorage.getItem(KEY) ?? "null");
const saveRun = (run: unknown) => sessionStorage.setItem(KEY, JSON.stringify(run));

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, "", "/invite");
});
afterEach(() => history.replaceState(null, "", "/"));

function sessionOf(options: Partial<UseWfFormOptions>) {
  // The same object, like a component's props: a spec may change them later.
  const own = Object.assign(options, { path: "/api/wf", name: "users/invite" });
  return createWfSession(own, { texts: getUiTexts() });
}

async function started(options: Partial<UseWfFormOptions>) {
  const session = sessionOf(options);
  const stop = session.start();
  await flushPromises();
  return { session, wf: session.wf, stop };
}

const persisted = { persistToken: "session" } as const;

describe("a 410 with no token: the run is dead", () => {
  it.each<[string, Partial<UseWfFormOptions>]>([
    ["body", {}],
    ["body, persistToken", persisted],
    ["body, persistToken, from a link", { ...persisted, initialToken: "link" }],
    ["query", { tokenTransport: "query" }],
    ["cookie", { tokenTransport: "cookie" }],
  ])("%s: on submit, nothing of it is left but the error", async (_, options) => {
    const api = server(await form("run-1"), gone());
    const { wf } = await started({ ...options, fetch: api.fetch });
    expect(wf.expired.value).toBe(false);
    await wf.submit({ username: "a" });

    expect(wf.expired.value).toBe(true);
    expect(wf.formDef.value).toBeNull();
    expect(wf.formData.value).toBeNull();
    expect(wf.token.value).toBeUndefined();
    expect(savedRun()).toBeNull();
    expect(wf.loading.value).toBe(false);
    expect(wf.finished.value).toBe(false);
    expect(wf.error.value).toMatchObject({ message: "Gone", status: 410, code: "WF_EXPIRED" });

    await wf.submit({});
    await wf.action("cancel");
    await wf.actionWithData("save", {});
    await wf.dispatchAction("save");
    expect(api.bodies).toHaveLength(2);
    expect(wf.error.value).toMatchObject({ status: 410 });
  });

  it.each(["body", "cookie"] as const)(
    "%s: a refused answer that carries a token keeps the run alive",
    async (tokenTransport) => {
      const api = server(await form("run-1"), gone({ wfs: "run-2" }), ok(mockFinished()));
      const { wf } = await started({ tokenTransport, fetch: api.fetch });
      await wf.submit({});
      expect(wf.expired.value).toBe(false);
      expect(wf.formDef.value).not.toBeNull();
      expect(wf.error.value).toMatchObject({ status: 410 });
      await wf.submit({});
      expect(wf.finished.value).toBe(true);
      if (tokenTransport === "body") expect(api.bodies[2]!.wfs).toBe("run-2");
    },
  );

  // Another tab finished the run: the server cleared the cookie they share.
  it("cookie: a submit the server finds no token with (WF_MISSING) is a dead run too", async () => {
    const missing = { status: 400, body: { message: "Missing", code: "WF_MISSING" } };
    const api = server(await form(), missing);
    const { wf } = await started({ tokenTransport: "cookie", fetch: api.fetch });
    await wf.submit({});
    expect(wf.expired.value).toBe(true);
    expect(wf.formDef.value).toBeNull();
  });

  it.each([
    [404, "WF_NOT_FOUND"],
    [403, "WF_FORBIDDEN"],
    [400, "OTHER"],
  ])("a %s (%s) is not", async (status, code) => {
    const api = server(await form("run-1"), { status, body: { message: "No", code } });
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    expect(wf.expired.value).toBe(false);
    expect(wf.formDef.value).not.toBeNull();
    expect(wf.token.value).toBe("run-1");
  });

  it("a start refused with WF_MISSING is a wrong setup, not a dead run", async () => {
    const api = server({ status: 400, body: { message: "Missing", code: "WF_MISSING" } });
    const { wf } = await started({ fetch: api.fetch });
    expect(wf.expired.value).toBe(false);
  });
});

describe("a saved run that turns out dead at the start", () => {
  it.each<[string, Partial<UseWfFormOptions>, string]>([
    ["initialToken", { initialToken: "link" }, "/invite"],
    ["the URL's", { tokenTransport: "query" }, "/invite?wfs=link"],
  ])("tries the link (%s) once, with no error in between", async (_, options, url) => {
    history.replaceState(null, "", url);
    saveRun({ link: "link", token: "dead" });
    const api = server(gone(), await form("run-2"));
    const onLinkUsed = vi.fn(() => {
      expect(api.bodies).toHaveLength(2);
    });
    const session = sessionOf({ ...persisted, ...options, fetch: api.fetch, onLinkUsed });
    const seen = new Set<unknown>();
    const loading: boolean[] = [];
    const eager = { immediate: true, flush: "sync" } as const;
    watch(
      [session.wf.error, session.wf.expired],
      (values) => values.forEach((v) => seen.add(v)),
      eager,
    );
    watch(session.wf.loading, (v) => loading.push(v), eager);
    session.start();
    await flushPromises();

    expect(api.bodies).toEqual([{ ...FRESH, wfs: "dead" }, LINK]);
    expect([...seen]).toEqual([null, false]);
    expect(loading).toEqual([false, true, false]);
    expect(session.wf.formDef.value).not.toBeNull();
    expect(savedRun()).toEqual({ link: "link", token: "run-2" });
    expect(onLinkUsed).toHaveBeenCalledTimes(1);
  });

  it("with no link: expired at once, and a reload starts a new run", async () => {
    saveRun({ token: "dead" });
    const api = server(gone(), await form("run-2"));
    const { wf } = await started({ ...persisted, fetch: api.fetch });
    expect(wf.expired.value).toBe(true);
    expect(api.bodies).toEqual([{ ...FRESH, wfs: "dead" }]);
    await started({ ...persisted, fetch: api.fetch });
    expect(api.bodies[1]).toEqual(FRESH);
  });

  it("a dead link ends in `expired`; no restart sends it again", async () => {
    saveRun({ link: "link", token: "dead" });
    const api = server(gone(), gone(), await form("run-2"), gone(), gone());
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    expect(api.bodies).toEqual([{ ...FRESH, wfs: "dead" }, LINK]);
    expect(wf.expired.value).toBe(true);
    expect(wf.error.value).toMatchObject({ status: 410 });
    expect(savedRun()).toBeNull();

    await wf.restart();
    expect(wf.formDef.value).not.toBeNull();
    await wf.submit({});
    expect(wf.expired.value).toBe(true);
    await wf.restart();
    expect(api.bodies.slice(2)).toEqual([FRESH, { input: { formData: {} }, wfs: "run-2" }, FRESH]);
  });

  it("a link that is the saved token is not sent twice", async () => {
    saveRun({ link: "link", token: "link" });
    const api = server(gone());
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    expect(api.bodies).toEqual([LINK]);
    expect(wf.expired.value).toBe(true);
  });

  it("only at the start: a submit's 410 does not send the link by itself", async () => {
    const api = server(await form("run-1"), gone());
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    await wf.submit({});
    await flushPromises();
    expect(api.bodies).toHaveLength(2);
    expect(wf.expired.value).toBe(true);
  });
});

describe("restart", () => {
  it.each<[string, Partial<UseWfFormOptions>]>([
    ["body", {}],
    ["query", { tokenTransport: "query" }],
    ["cookie", { tokenTransport: "cookie" }],
  ])("%s, no link: a new run, with the start's input", async (_, options) => {
    const api = server(await form("run-1"), gone(), await form("run-2"), gone(), await form());
    const { wf } = await started({ ...options, input: { plan: "a" }, fetch: api.fetch });
    const key = wf.formKey.value;
    await wf.submit({});
    await wf.restart();
    expect(api.bodies[2]).toEqual({ ...FRESH, input: { formData: { plan: "a" } } });
    expect(wf.expired.value).toBe(false);
    expect(wf.error.value).toBeNull();
    expect(wf.formDef.value).not.toBeNull();
    expect(wf.formKey.value).toBe(key + 1);

    await wf.submit({});
    await wf.restart({ plan: "b" });
    expect(api.bodies[4]).toEqual({ ...FRESH, input: { formData: { plan: "b" } } });
  });

  it.each<[string, Partial<UseWfFormOptions>, string]>([
    ["body", { initialToken: "link" }, "/invite"],
    ["body, persistToken", { initialToken: "link", ...persisted }, "/invite?wfs=link"],
    ["query, persistToken", { tokenTransport: "query", ...persisted }, "/invite?wfs=link"],
    ["cookie", { initialToken: "link", tokenTransport: "cookie" }, "/invite"],
  ])("%s: sends the link the run started from, gone from the page or not", async (_, opts, url) => {
    history.replaceState(null, "", url);
    const api = server(await form("run-1"), gone(), await form("run-2"));
    const options: Partial<UseWfFormOptions> = { ...opts, fetch: api.fetch };
    options.onLinkUsed = vi.fn(() => {
      options.initialToken = undefined;
      history.replaceState(null, "", "/invite");
    });
    const { wf } = await started(options);
    expect(options.onLinkUsed).toHaveBeenCalledTimes(1);
    await wf.submit({});
    await wf.restart();
    expect(api.bodies[2]).toEqual(LINK);
    expect(wf.formDef.value).not.toBeNull();
    expect(options.onLinkUsed).toHaveBeenCalledTimes(1);
  });

  it("does not send a link that was the dead run's own token", async () => {
    const api = server(await form("link"), gone(), await form("run-2"));
    const { wf } = await started({ initialToken: "link", fetch: api.fetch });
    await wf.submit({});
    await wf.restart();
    expect(api.bodies[2]).toEqual(FRESH);
  });

  it.each(["retry", "start"] as const)("%s() of a dead run is a restart", async (method) => {
    const api = server(await form("run-1"), gone(), await form("run-2"));
    const { wf } = await started({ input: { plan: "a" }, fetch: api.fetch });
    await wf.submit({ username: "a" });
    await wf[method]();
    expect(api.bodies[2]).toEqual({ ...FRESH, input: { formData: { plan: "a" } } });
    expect(wf.expired.value).toBe(false);
  });
});

describe("two requests in flight (a `fetch` that ignores the abort)", () => {
  it("a 410 of the aborted one changes nothing: the newer one decides", async () => {
    const api = server(await form("run-1"));
    const { wf } = await started({ fetch: api.fetch });
    void wf.submit({});
    void wf.action("resend");
    api.pending[0]!(gone());
    await flushPromises();
    expect(wf.expired.value).toBe(false);
    expect(wf.token.value).toBe("run-1");
    api.pending[1]!(gone());
    await flushPromises();
    expect(wf.expired.value).toBe(true);
  });

  it("a late answer of a dead run touches neither the expired state nor the new run", async () => {
    const api = server(await form("run-1"));
    const { wf } = await started({ ...persisted, fetch: api.fetch });
    void wf.submit({});
    void wf.submit({});
    void wf.submit({});
    // The first 410 may be about the requests before it: it takes a second one.
    api.pending[2]!(gone());
    await flushPromises();
    expect(wf.expired.value).toBe(false);
    void wf.submit({});
    api.pending[3]!(gone());
    await flushPromises();
    api.pending[0]!(await form("late"));
    await flushPromises();
    expect(wf.expired.value).toBe(true);
    expect(wf.token.value).toBeUndefined();
    expect(savedRun()).toBeNull();

    const restarted = wf.restart();
    api.pending[1]!(await form("late"));
    await flushPromises();
    expect(wf.token.value).toBeUndefined();
    expect(wf.formDef.value).toBeNull();
    expect(wf.loading.value).toBe(true);
    api.pending[4]!(await form("run-2"));
    await restarted;
    expect(savedRun()).toEqual({ token: "run-2" });
  });
});

describe("a 410 for a token whose last request got no answer", () => {
  it.each([
    ["body", "no answer", offline],
    ["cookie", "no answer", offline],
    ["body", "a 502 of a proxy", ofProxy()],
    ["cookie", "a 504 of a proxy", ofProxy(504)],
  ] as const)(
    "%s, %s: is a plain error the first time, and final the second",
    async (tokenTransport, _, none) => {
      const api = server(await form("run-1"), none, gone(), gone());
      const { wf } = await started({ ...persisted, tokenTransport, fetch: api.fetch });
      const { value: def } = wf.formDef;
      await wf.submit({ username: "a" });
      await wf.retry();
      expect(wf.error.value).toMatchObject({ status: 410, code: "WF_EXPIRED" });
      expect(wf.expired.value).toBe(false);
      expect(wf.formDef.value).toBe(def);
      if (tokenTransport === "body") {
        expect(wf.token.value).toBe("run-1");
        expect(savedRun()).toEqual({ token: "run-1" });
      }
      await wf.retry();
      expect(wf.expired.value).toBe(true);
    },
  );

  // WHY: the 502 counted as an answer, and the submit that came while the server was still at work
  // with the token ended a run that went on.
  it("a proxy gave up while the server went on: the submits after it reach the next step", async () => {
    const api = server(await form("run-1"), ofProxy(), gone(), await form("run-2"));
    const { wf } = await started({ ...persisted, fetch: api.fetch });
    await wf.submit({ username: "a" });
    expect(savedRun()).toEqual({ token: "run-1", pending: true });
    await wf.submit({ username: "a" });
    expect([wf.expired.value, wf.token.value]).toEqual([false, "run-1"]);
    await wf.submit({ username: "a" });
    expect(api.bodies.slice(1).map(({ wfs }) => wfs)).toEqual(["run-1", "run-1", "run-1"]);
    expect([wf.error.value, wf.token.value]).toEqual([null, "run-2"]);
  });

  it("a proxy gave up on the link: it stays, neither reported as used nor dead", async () => {
    const api = server(ofProxy(503), gone(), await form("run-1"));
    const onLinkUsed = vi.fn();
    const { wf } = await started({ initialToken: "link", onLinkUsed, fetch: api.fetch });
    await wf.start();
    expect([onLinkUsed.mock.calls.length, wf.expired.value]).toEqual([0, false]);
    await wf.start();
    expect(api.bodies).toEqual([LINK, LINK, LINK]);
    expect(onLinkUsed).toHaveBeenCalledTimes(1);
  });

  it.each<[string, Answer]>([
    ["words", { status: 502, body: { message: "The bank is closed" } }],
    ["the token", { status: 502, body: { wfs: "run-1" } }],
    ["Retry-After", { ...ofProxy(503), headers: { "Retry-After": "30" } }],
    ["a time to wait", { status: 503, body: { errors: [{ params: { retryAfter: 30 } }] } }],
    ["another status", ofProxy(500)],
  ])("a server that answers with %s has answered: the next 410 is final", async (_, answer) => {
    const api = server(await form("run-1"), answer, gone());
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    await wf.submit({});
    expect(wf.expired.value).toBe(true);
  });

  it.each([offline, ofProxy()])("any answer clears it", async (none) => {
    const taken: Answer = { status: 409, body: { message: "Taken" } };
    const api = server(await form("run-1"), none, taken, gone());
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    await wf.submit({});
    await wf.submit({});
    expect(wf.expired.value).toBe(true);
  });

  it("the saved entry says so while a request is out, for the page after a reload", async () => {
    const api = server(await form("run-1"));
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    expect(savedRun()).toEqual({ link: "link", token: "run-1" });
    void wf.submit({});
    const saved = { link: "link", token: "run-1", pending: true };
    expect(savedRun()).toEqual(saved);
    api.pending[0]!({ status: 409, body: null });
    await flushPromises();
    expect(savedRun()).toEqual({ link: "link", token: "run-1" });

    saveRun(saved);
    const reloaded = server(gone(), gone(), await form("run-2"));
    const next = await started({ ...persisted, initialToken: "link", fetch: reloaded.fetch });
    expect(next.wf.expired.value).toBe(false);
    expect(next.wf.error.value).toMatchObject({ status: 410 });
    expect(savedRun()).toEqual({ link: "link", token: "run-1" });
    expect(reloaded.bodies).toHaveLength(1);
    // Now it is final: the link's turn.
    await next.wf.retry();
    expect(reloaded.bodies.slice(1)).toEqual([{ ...FRESH, wfs: "run-1" }, LINK]);
    expect(next.wf.formDef.value).not.toBeNull();
  });

  it("the link stays: neither reported as used nor dead", async () => {
    saveRun({ link: "link", token: "link", pending: true });
    const api = server(gone(), await form("run-1"));
    const onLinkUsed = vi.fn();
    const { wf } = await started({
      ...persisted,
      initialToken: "link",
      onLinkUsed,
      fetch: api.fetch,
    });
    expect(onLinkUsed).not.toHaveBeenCalled();
    await wf.start();
    expect(api.bodies).toEqual([LINK, LINK]);
    expect(onLinkUsed).toHaveBeenCalledTimes(1);
    expect(wf.formDef.value).not.toBeNull();
  });
});

describe("the edges", () => {
  it("a link a restart went back to does not come back after a newer one", async () => {
    const api = server(await form("run-1"), gone(), await form("run-2"), await form("run-3"));
    const options: Partial<UseWfFormOptions> = { initialToken: "link", fetch: api.fetch };
    const { wf } = await started(options);
    await wf.submit({});
    options.initialToken = undefined;
    await wf.restart();
    expect(api.bodies[2]).toEqual(LINK);
    options.initialToken = "newer";
    await wf.start();
    expect(api.bodies[3]).toEqual({ ...FRESH, wfs: "newer" });
    options.initialToken = undefined;
    void wf.start();
    expect(api.bodies[4]).toEqual({ ...FRESH, wfs: "run-3" });
  });

  it("a retry after a network error still falls back to the link", async () => {
    saveRun({ link: "link", token: "dead" });
    const api = server(offline, gone(), gone(), await form("run-2"));
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    await wf.retry();
    await wf.retry();
    expect(api.bodies.slice(2)).toEqual([{ ...FRESH, wfs: "dead" }, LINK]);
    expect(wf.formDef.value).not.toBeNull();
  });

  it("a start mid-run does not fall back to a link that has been answered", async () => {
    const api = server(await form("run-1"), gone());
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    await wf.start();
    expect(api.bodies.slice(1)).toEqual([{ ...FRESH, wfs: "run-1" }]);
    expect(wf.expired.value).toBe(true);
  });

  it("an event is no input (`onClick={restart}`)", async () => {
    const api = server(await form("run-1"), gone(), await form("run-2"), await form("run-3"));
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    await wf.restart(new Event("click") as never);
    await wf.start(new Event("click") as never);
    expect(api.bodies[2]).toEqual(FRESH);
    expect(api.bodies[3]).toEqual({ ...FRESH, wfs: "run-2" });
  });

  it.each(["body", "cookie"] as const)(
    "%s: a restart while one is under way sends nothing",
    async (tokenTransport) => {
      const api = server(await form("run-1"), gone());
      const { wf } = await started({ initialToken: "link", tokenTransport, fetch: api.fetch });
      await wf.submit({});
      const both = [wf.restart(), wf.restart()];
      await flushPromises();
      void wf.restart();
      expect(api.bodies.slice(2)).toEqual([LINK]);
      api.pending[0]!(gone());
      await Promise.all(both);
      expect(api.bodies).toHaveLength(3);
      void wf.restart();
      expect(api.bodies[3]).toEqual(FRESH);
    },
  );

  // `@error="e => form.restart()"`: it calls while the restart that got the 410 settles.
  it.each(["restart", "retry", "start"] as const)(
    "%s() from a watcher of `expired`: the link, then one new run, then no more",
    async (method) => {
      const api = server(await form("run-1"), ...Array.from({ length: 9 }, () => gone()));
      const { wf } = await started({ initialToken: "link", fetch: api.fetch });
      const stopWatching = watch(wf.expired, (expired) => {
        if (expired) void wf[method]();
      });
      await wf.submit({});
      await flushPromises();
      await flushPromises();
      expect(api.bodies.slice(2)).toEqual([LINK, FRESH]);
      expect(wf.expired.value).toBe(true);
      expect(wf.loading.value).toBe(false);

      // Later, by hand, it goes out again.
      stopWatching();
      void wf.restart();
      expect(api.bodies.slice(4)).toEqual([FRESH]);
    },
  );

  it("a restart that follows one just refused is the one a third call joins", async () => {
    const api = server(await form("run-1"), gone(), gone());
    const { wf } = await started({ initialToken: "link", fetch: api.fetch });
    await wf.submit({});
    const stopWatching = watch(wf.expired, (expired) => {
      if (expired) void wf.restart();
    });
    await wf.restart();
    await flushPromises();
    stopWatching();
    void wf.restart();
    expect(api.bodies.slice(2)).toEqual([LINK, FRESH]);
    api.pending[0]!(await form("run-2"));
    await flushPromises();
    expect(wf.token.value).toBe("run-2");
  });

  // WHY: a double click on the button of the error screen started two runs.
  it("two retries at once are one restart; one after its failure sends again", async () => {
    const api = server(await form("run-1"), gone(), offline, await form("run-2"));
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    await Promise.all([wf.retry(), wf.retry()]);
    expect(api.bodies).toHaveLength(3);
    expect(wf.error.value).toMatchObject({ message: "offline" });
    await wf.retry();
    expect(api.bodies.slice(2)).toEqual([FRESH, FRESH]);
    expect(wf.formDef.value).not.toBeNull();
  });

  it("a retry in the handler of the restart's own failure is not lost", async () => {
    const api = server(await form("run-1"), gone(), offline, await form("run-2"));
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    const stop = watch(wf.error, (error) => error && void wf.retry());
    await wf.retry();
    await flushPromises();
    stop();
    expect(api.bodies.slice(2)).toEqual([FRESH, FRESH]);
    expect(wf.formDef.value).not.toBeNull();
  });

  it("cookie: the link and the cookie are one run: no answer to one makes the other's 410 plain", async () => {
    const api = server(await form(), offline, gone(), gone());
    const { wf } = await started({
      initialToken: "link",
      tokenTransport: "cookie",
      fetch: api.fetch,
    });
    await wf.submit({});
    await wf.restart();
    expect(api.bodies[2]).toEqual(LINK);
    expect(wf.expired.value).toBe(false);
    expect(wf.error.value).toMatchObject({ status: 410 });
    await wf.retry();
    expect(api.bodies[3]).toEqual(LINK);
    expect(wf.expired.value).toBe(true);
  });

  it("an entry that holds another token by now is left alone", async () => {
    saveRun({ link: "link", token: "dead" });
    const api = server();
    const { wf } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    saveRun({ link: "link", token: "other" });
    api.pending[0]!(gone());
    await flushPromises();
    expect(wf.expired.value).toBe(true);
    expect(savedRun()).toEqual({ link: "link", token: "other" });
    expect(api.bodies).toHaveLength(1);
  });

  it("a submit after a finish (WF_MISSING) leaves it finished", async () => {
    const missing = { status: 400, body: { message: "Missing", code: "WF_MISSING" } };
    const api = server(await form("run-1"), ok(mockFinished()), missing);
    const { wf } = await started({ fetch: api.fetch });
    await wf.submit({});
    await wf.submit({});
    expect(wf.finished.value).toBe(true);
    expect(wf.expired.value).toBe(false);
  });
});

describe("a stop and a start around it", () => {
  const saved = { link: "link", token: "dead" };

  it("a stopped session does not try the link; the next start does, once", async () => {
    saveRun(saved);
    const api = server();
    const { session, stop } = await started({
      ...persisted,
      initialToken: "link",
      fetch: api.fetch,
    });
    stop();
    api.pending[0]!(gone());
    await flushPromises();
    expect(api.bodies).toHaveLength(1);
    expect(session.wf.error.value).toBeNull();

    session.start()();
    session.start();
    await flushPromises();
    expect(api.bodies.slice(1)).toEqual([LINK]);
    api.pending[1]!(await form("run-2"));
    await flushPromises();
    expect(session.wf.formDef.value).not.toBeNull();
  });

  it("nor does an aborted one (an unmount)", async () => {
    saveRun(saved);
    const api = server();
    const { session } = await started({ ...persisted, initialToken: "link", fetch: api.fetch });
    session.abort();
    api.pending[0]!(gone());
    await flushPromises();
    expect(api.bodies).toHaveLength(1);
  });

  it("a dead run stays expired: a start sends nothing", async () => {
    const api = server(await form("run-1"), gone());
    const { session, stop } = await started({ fetch: api.fetch });
    await session.wf.submit({});
    stop();
    await flushPromises();
    session.start();
    await flushPromises();
    expect(session.wf.expired.value).toBe(true);
    expect(api.bodies).toHaveLength(2);
  });

  it.each([
    ["body", "a link", { ...LINK }],
    ["body", "no link", { ...FRESH, input: { formData: { plan: "b" } } }],
    ["cookie", "a link", { ...LINK }],
  ] as const)(
    "%s, %s: a restart in flight is not sent twice; one aborted before its answer goes out again",
    async (tokenTransport, _, sent) => {
      const api = server(await form("run-1"), gone());
      const initialToken = "wfs" in sent ? sent.wfs : undefined;
      const options = { initialToken, tokenTransport, fetch: api.fetch };
      const { session, stop } = await started(options);
      await session.wf.submit({});
      void session.wf.restart({ plan: "b" });
      stop();
      const stopAgain = session.start();
      await flushPromises();
      expect(api.bodies.slice(2)).toEqual([sent]);

      stopAgain();
      await flushPromises();
      expect(api.signals[2]!.aborted).toBe(true);
      session.start();
      if (tokenTransport === "cookie") {
        // It waits for the aborted request, whose answer still counts.
        await flushPromises();
        expect(api.bodies).toHaveLength(3);
        api.pending[0]!(await form());
      } else {
        await flushPromises();
        expect(api.bodies.slice(3)).toEqual([sent]);
        api.pending[1]!(await form("run-2"));
      }
      await flushPromises();
      expect(session.wf.formDef.value).not.toBeNull();
    },
  );
});
