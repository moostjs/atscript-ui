// @vitest-environment node
import { HandleStateStrategy, WfStateStoreMemory } from "@moostjs/event-wf";
import { createHttpApp } from "@wooksjs/event-http";
import { createWfApp } from "@wooksjs/event-wf";
import { createAsHttpOutlet, handleAsOutletRequest, useAtscriptWf } from "@atscript/moost-wf";
import { getUiTexts } from "@atscript/ui";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginForm } from "../__tests__/fixtures/login-form.as";
import { MfaForm } from "../__tests__/fixtures/mfa-form.as";
import { createWfSession, type UseWfFormOptions } from "./session";

// Why: the real trigger takes a handle out of its store as the request arrives
// and puts it back once the step has run; an aborted fetch does not stop it. A
// request in between gets a 410 for a run that is alive a moment later — and the
// session dropped its token.

const NAME = "race/login";
const LOGIN = { username: "ann", password: "x" };

/** While set, every step waits for it: a slow server. */
let slow: Promise<void> | undefined;
let release: () => void;
function slowDown(): void {
  slow = new Promise((resolve) => {
    release = () => {
      slow = undefined;
      resolve();
    };
  });
}

const step = (Form: typeof LoginForm | typeof MfaForm) => async () => {
  await slow;
  useAtscriptWf(Form as typeof LoginForm).resolveInput();
};

function realServer() {
  const http = createHttpApp();
  const wf = createWfApp<Record<string, unknown>>();
  const state = new HandleStateStrategy({ store: new WfStateStoreMemory() });
  wf.step("race-login", { handler: step(LoginForm) });
  wf.step("race-code", { handler: step(MfaForm) });
  wf.flow(NAME, ["race-login", "race-code"]);
  http.post("/wf", () =>
    handleAsOutletRequest(
      {
        allow: [NAME],
        state,
        outlets: [createAsHttpOutlet()],
        token: { read: ["body"], write: "body", name: "wfs" },
      },
      {
        start: (id, context, opts) => wf.start(id, context as never, opts as never),
        resume: (s, opts) => wf.resume(s as never, opts as never),
      },
    ),
  );
  /** Rejects as it is aborted; the server goes on. */
  const fetch = (_url: string, init: RequestInit) =>
    new Promise<Response>((resolve, reject) => {
      init.signal?.addEventListener("abort", () =>
        reject(new DOMException("aborted", "AbortError")),
      );
      void http
        .request("/wf", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: init.body as string,
        })
        .then((res) => resolve(res!), reject);
    });
  return { state, fetch: fetch as unknown as typeof globalThis.fetch };
}

/** Lets the server take in, or answer, what is on its way. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// The server needs node's own `Request`; the session, of a browser only these two.
const storage = new Map<string, string>();
vi.stubGlobal("window", {
  location: { pathname: "/login", search: "", href: "http://localhost/login" },
});
vi.stubGlobal("sessionStorage", {
  getItem: (key: string) => storage.get(key) ?? null,
  setItem: (key: string, value: string) => storage.set(key, value),
  removeItem: (key: string) => storage.delete(key),
});
afterAll(() => vi.unstubAllGlobals());

const api = realServer();
beforeEach(() => {
  storage.clear();
  slow = undefined;
});

/** A page: a new session over what the tab has saved. */
async function open(options?: Partial<UseWfFormOptions>) {
  const session = createWfSession(
    { path: "/wf", name: NAME, persistToken: "session", fetch: api.fetch, ...options },
    { texts: getUiTexts() },
  );
  session.start();
  await settle();
  return session;
}

/** The handle of a run paused at its first step: an emailed link. */
async function mintLink(): Promise<string> {
  const res = await api.fetch("/wf", { body: JSON.stringify({ wfid: NAME }) });
  return ((await res.json()) as { wfs: string }).wfs;
}

const field = (session: { wf: { formDef: { value: unknown } } }) =>
  (session.wf.formDef.value as { fields: { path: string }[] } | null)?.fields[0]?.path;

describe("createWfSession against the real trigger: a request while another one holds the handle", () => {
  it("a reload during a slow submit: a plain error, and a retry shows the next step", async () => {
    const before = await open();
    const token = before.wf.token.value;
    slowDown();
    void before.wf.submit(LOGIN);
    await settle();
    before.abort();

    const page = await open();
    expect(page.wf.error.value).toMatchObject({ status: 410 });
    expect(page.wf.expired.value).toBe(false);
    expect(page.wf.token.value).toBe(token);

    release();
    await settle();
    await page.wf.retry();
    expect(page.wf.error.value).toBeNull();
    expect(field(page)).toBe("code");
  });

  it("an action during a slow submit: the form stays, and the next submit goes on", async () => {
    const page = await open();
    const { value: def } = page.wf.formDef;
    slowDown();
    void page.wf.submit(LOGIN);
    await settle();
    await page.wf.action("resend");
    expect(page.wf.error.value).toMatchObject({ status: 410 });
    expect(page.wf.expired.value).toBe(false);
    expect(page.wf.formDef.value).toBe(def);

    release();
    await settle();
    await page.wf.submit(LOGIN);
    expect(field(page)).toBe("code");
  });

  it("a link reloaded while its first load is still processed", async () => {
    const link = await mintLink();
    slowDown();
    const before = await open({ initialToken: link });
    before.abort();

    const page = await open({ initialToken: link });
    expect(page.wf.error.value).toMatchObject({ status: 410 });
    expect(page.wf.expired.value).toBe(false);

    release();
    await settle();
    await page.wf.retry();
    expect(field(page)).toBe("username");
  });

  it("a run that is gone for good expires on the second 410", async () => {
    const page = await open();
    slowDown();
    void page.wf.submit(LOGIN);
    await settle();
    await page.wf.action("resend");
    release();
    await settle();
    await api.state.consume(page.wf.token.value!.replace(/^[^.]*\./, ""));
    await page.wf.submit(LOGIN);
    expect(page.wf.expired.value).toBe(true);
  });
});
