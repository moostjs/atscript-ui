// @vitest-environment node
import { HandleStateStrategy, StepRetriableError, WfStateStoreMemory } from "@moostjs/event-wf";
import { createHttpApp } from "@wooksjs/event-http";
import { createWfApp, useWfState } from "@wooksjs/event-wf";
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
/** Its first step reads the start data, and fails as long as `down`. */
const WITH_DATA = "race/with-data";
let down = false;
/** The input each run of that step got. */
const got: unknown[] = [];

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
  wf.step("race-data", {
    handler: () => {
      got.push(useWfState().input<{ formData?: unknown }>()?.formData);
      if (down) throw new StepRetriableError(new Error("Down"));
    },
  });
  wf.flow(WITH_DATA, ["race-data", "race-login"]);
  http.post("/wf", () =>
    handleAsOutletRequest(
      {
        allow: [NAME, WITH_DATA],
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

/** Waits for the state itself, not for a time: the machine may be busy. */
const until = (check: () => void | Promise<void>) => vi.waitFor(check, { timeout: 4000 });
/** The run's state: `null` while a request holds the handle (and once it is gone). */
const stored = (token: string | undefined) => api.state.retrieve(token!.replace(/^[^.]*\./, ""));
const taken = (token: string | undefined) =>
  until(async () => expect(await stored(token)).toBeNull());
const putBack = (token: string | undefined) =>
  until(async () => expect(await stored(token)).not.toBeNull());

/** A page: a new session over what the tab has saved. */
function load(options?: Partial<UseWfFormOptions>) {
  const session = createWfSession(
    { path: "/wf", name: NAME, persistToken: "session", fetch: api.fetch, ...options },
    { texts: getUiTexts() },
  );
  session.start();
  return session;
}

/** A page whose first request has been answered. */
async function open(options?: Partial<UseWfFormOptions>) {
  const session = load(options);
  await until(() => expect(session.wf.loading.value).toBe(false));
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
    await taken(token);
    before.abort();

    const page = await open();
    expect(page.wf.error.value).toMatchObject({ status: 410 });
    expect(page.wf.expired.value).toBe(false);
    expect(page.wf.token.value).toBe(token);

    release();
    await putBack(page.wf.token.value);
    await page.wf.retry();
    expect(page.wf.error.value).toBeNull();
    expect(field(page)).toBe("code");
  });

  it("an action during a slow submit: the form stays, and the next submit goes on", async () => {
    const page = await open();
    const { value: def } = page.wf.formDef;
    slowDown();
    void page.wf.submit(LOGIN);
    await taken(page.wf.token.value);
    await page.wf.action("resend");
    expect(page.wf.error.value).toMatchObject({ status: 410 });
    expect(page.wf.expired.value).toBe(false);
    expect(page.wf.formDef.value).toBe(def);

    release();
    await putBack(page.wf.token.value);
    await page.wf.submit(LOGIN);
    expect(field(page)).toBe("code");
  });

  it("a link reloaded while its first load is still processed", async () => {
    const link = await mintLink();
    slowDown();
    const before = load({ initialToken: link });
    await taken(link);
    before.abort();
    // A reload takes longer than a form that replaces another one.
    await until(() => expect(before.wf.loading.value).toBe(false));

    const page = await open({ initialToken: link });
    expect(page.wf.error.value).toMatchObject({ status: 410 });
    expect(page.wf.expired.value).toBe(false);

    release();
    await putBack(page.wf.token.value);
    await page.wf.retry();
    expect(field(page)).toBe("username");
  });

  // WHY: the second form asked while the server was at work for the first one, and got the 410.
  it.each(["the old one leaves first", "the new one comes first"])(
    "a form replaced by another at once: %s",
    async (order) => {
      const link = await mintLink();
      const sent: string[] = [];
      const fetch = ((url: string, init: RequestInit) => {
        sent.push(init.body as string);
        return api.fetch(url, init);
      }) as typeof globalThis.fetch;
      slowDown();
      const before = load({ initialToken: link, persistToken: undefined, fetch });
      await taken(link);
      if (order === "the old one leaves first") before.abort();
      const page = load({ initialToken: link, persistToken: undefined, fetch });
      before.abort();
      release();
      await until(() => expect(page.wf.loading.value).toBe(false));

      expect(page.wf.error.value).toBeNull();
      expect(field(page)).toBe("username");
      expect(sent).toHaveLength(1);
      await page.wf.submit(LOGIN);
      expect(field(page)).toBe("code");
    },
  );

  it("a run that is gone for good expires on the second 410", async () => {
    const page = await open();
    slowDown();
    void page.wf.submit(LOGIN);
    await taken(page.wf.token.value);
    await page.wf.action("resend");
    release();
    await putBack(page.wf.token.value);
    await api.state.consume(page.wf.token.value!.replace(/^[^.]*\./, ""));
    await page.wf.submit(LOGIN);
    expect(page.wf.expired.value).toBe(true);
  });
});

it("against the real trigger: a first step that failed gets the start data again", async () => {
  down = true;
  const { wf } = await open({ name: WITH_DATA, input: { plan: "a" } });
  expect(wf.error.value).toMatchObject({ message: "Down" });
  await wf.retry();
  down = false;
  await wf.retry();
  expect(got).toEqual([{ plan: "a" }, { plan: "a" }, { plan: "a" }]);
  expect(field({ wf })).toBe("username");
  // Now the login step waits: the start data is no answer to it.
  await wf.retry();
  expect(wf.error.value).toBeNull();
  expect(wf.errors.value).toEqual({});
  expect(field({ wf })).toBe("username");
});
