import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { UseWfFormOptions } from "./session";
import {
  flushPromises,
  form,
  gone,
  mockFinished,
  offline,
  ok,
  server,
  startSession,
} from "../__tests__/wf-helpers";

// WHY: the server takes the input of a request with a token as the answer to the
// step that waits. With `input` from the address bar (`/login?authz=x`), a link of
// a foreign page, or a reload, approved a consent step the user had not seen.

const KEY = "wf:/login:auth/login";
const LINK = { wfid: "auth/login", wfs: "link" };
const NEW_RUN = { wfid: "auth/login", input: { formData: { authz: "x" } } };
const saveRun = (run: unknown) => sessionStorage.setItem(KEY, JSON.stringify(run));

beforeEach(() => {
  sessionStorage.clear();
  history.replaceState(null, "", "/login");
});
afterEach(() => history.replaceState(null, "", "/"));

async function started(options: Partial<UseWfFormOptions>, ...answers: Parameters<typeof server>) {
  const { fetch, bodies } = server(...answers);
  const base = { path: "/api/wf", name: "auth/login", input: { authz: "x" }, fetch };
  const { result: wf } = startSession({ ...base, ...options });
  await flushPromises();
  return { wf, bodies };
}

const failed = (wfs = "run-1", status = 200) => ({ status, body: { error: "Down", wfs } });
/** `failed()` of a server that says whether the step that failed is the one that got the input. */
const failedAt = (resendInput: boolean | undefined, wfs?: string) => {
  const { status, body } = failed(wfs);
  return { status, body: { ...body, resendInput } };
};
const link = { initialToken: "link" };
const persisted = { persistToken: "session" } as const;
const cookie = { tokenTransport: "cookie" } as const;
const query = { tokenTransport: "query" } as const;

describe("`input` is start data", () => {
  it.each<[string, Partial<UseWfFormOptions>]>([
    ["body", {}],
    ["query", query],
    ["persistToken", persisted],
    ["cookie", cookie],
  ])("%s, no token: the start has it", async (_, options) => {
    const { bodies } = await started(options, await form("run-1"));
    expect(bodies).toEqual([NEW_RUN]);
  });

  it.each<[string, Partial<UseWfFormOptions>]>([
    ["initialToken", link],
    ["initialToken, persistToken", { ...link, ...persisted }],
    ["initialToken, cookie", { ...link, ...cookie }],
    ["the URL's token", query],
  ])("%s: a start from a link does not, nor does its retry", async (_, options) => {
    if (options === query) history.replaceState(null, "", "/login?wfs=link");
    const { wf, bodies } = await started(options, offline, await form("link"));
    await wf.retry();
    expect(bodies).toEqual([LINK, LINK]);
    expect(wf.formDef.value).not.toBeNull();
  });

  it("nor with other names for the token and the workflow", async () => {
    const names = { tokenName: "t", wfidName: "w" };
    const { bodies } = await started({ ...link, ...names }, await form());
    expect(bodies).toEqual([{ w: "auth/login", t: "link" }]);
  });

  it.each([
    ["no link", undefined, {}],
    ["its link", "link", link],
  ])("a saved run after a reload, with %s: no input", async (_, from, options) => {
    saveRun({ link: from, token: "saved" });
    const { bodies } = await started({ ...persisted, ...options }, await form("saved"));
    expect(bodies).toEqual([{ ...LINK, wfs: "saved" }]);
  });

  it("a dead saved run gives way to its link: no input with either", async () => {
    saveRun({ link: "link", token: "dead" });
    const { bodies } = await started({ ...persisted, ...link }, gone(), await form("link"));
    expect(bodies).toEqual([{ ...LINK, wfs: "dead" }, LINK]);
  });

  it.each([
    ["body", "restart", {}],
    ["body", "retry", {}],
    ["body", "start", {}],
    ["persistToken", "restart", persisted],
    ["cookie", "restart", cookie],
  ] as const)("%s: %s() after a dead link is a new run, with it", async (_, method, options) => {
    const { wf, bodies } = await started({ ...link, ...options }, gone(), await form("run-1"));
    expect(wf.expired.value).toBe(true);
    await wf[method]();
    expect(bodies).toEqual([LINK, NEW_RUN]);
  });

  it("the same request again has it once its token is gone", async () => {
    const { wf, bodies } = await started(link, ok(mockFinished()), await form("run-1"));
    await wf.retry();
    expect(bodies).toEqual([LINK, NEW_RUN]);
  });

  it("start(input) in the middle of a run does not send it, after the run it does", async () => {
    const answers = [await form("run-1"), await form("run-1"), ok(mockFinished()), await form()];
    const { wf, bodies } = await started({}, ...answers);
    await wf.start({ authz: "y" });
    expect(bodies[1]).toEqual({ ...LINK, wfs: "run-1" });
    await wf.submit({});
    await wf.start({ authz: "y" });
    expect(bodies[3]).toEqual({ ...NEW_RUN, input: { formData: { authz: "y" } } });
  });

  // WHY: a first step that fails (the database is down) runs again on a retry, and
  // needs the start data: the server gives a step the input of its own request only.
  describe("a new run whose first step failed", () => {
    const AGAIN = { ...NEW_RUN, wfs: "run-1" };
    const RESUME = { ...LINK, wfs: "run-1" };

    it.each([200, 503])("%s: each retry has it, until there is a form", async (status) => {
      const { wf, bodies } = await started(
        {},
        failed("run-1", status),
        failed("run-1", status),
        await form("run-1"),
        await form("run-1"),
        await form("run-1"),
      );
      await wf.retry();
      await wf.retry();
      expect(bodies).toEqual([NEW_RUN, AGAIN, AGAIN]);
      await wf.retry();
      await wf.start({ authz: "y" });
      expect(bodies.slice(3)).toEqual([RESUME, RESUME]);
    });

    it("follows a renewed token", async () => {
      const { wf, bodies } = await started({}, failed(), failed("run-2"), await form("run-2"));
      await wf.retry();
      await wf.retry();
      expect(bodies[2]).toEqual({ ...NEW_RUN, wfs: "run-2" });
    });

    it("an error with a form is a step that waits: no input", async () => {
      const refused = { ...(await form("run-1")), status: 422 };
      const { wf, bodies } = await started({}, refused, await form("run-1"));
      await wf.retry();
      expect(bodies).toEqual([NEW_RUN, RESUME]);
    });

    // The server may have moved on to a step that waits, under the same token.
    it.each([
      ["no answer", offline],
      ["an answer without a token (a proxy)", { status: 504, body: { message: "Timeout" } }],
    ])("a retry that got %s: the next has no input", async (_, answer) => {
      const { wf, bodies } = await started({}, failed(), answer, await form("run-1"));
      await wf.retry();
      await wf.retry();
      expect(bodies).toEqual([NEW_RUN, AGAIN, RESUME]);
    });

    it("nor after another request", async () => {
      const { wf, bodies } = await started({}, failed(), failed(), await form("run-1"));
      await wf.submit({ code: "1" });
      await wf.start({ authz: "y" });
      expect(bodies.slice(1)).toEqual([
        { wfs: "run-1", input: { formData: { code: "1" } } },
        RESUME,
      ]);
    });

    it("nor after a reload", async () => {
      await started(persisted, failed());
      const { bodies } = await started(persisted, await form("run-1"));
      expect(bodies).toEqual([RESUME]);
    });

    it.each([
      [false, RESUME],
      [true, AGAIN],
      [undefined, AGAIN],
    ])("`resendInput: %s`", async (resend, again) => {
      const { wf, bodies } = await started({}, failedAt(resend), await form("run-1"));
      await wf.retry();
      expect(bodies).toEqual([NEW_RUN, again]);
    });

    it("a later step failed, again and again: no input; with a new run it goes out", async () => {
      const no = failedAt(false);
      const { wf, bodies } = await started({}, no, no, await form("run-1"), gone(), await form());
      await wf.retry();
      await wf.retry();
      await wf.retry();
      expect(wf.expired.value).toBe(true);
      await wf.retry();
      expect(bodies).toEqual([NEW_RUN, RESUME, RESUME, RESUME, NEW_RUN]);
    });

    it.each(["restart", "retry"] as const)(
      "a later step failed and the run died: %s() is a new run, with it",
      async (method) => {
        const { wf, bodies } = await started({}, failedAt(false), gone(), await form("run-2"));
        await wf.retry();
        await wf[method]();
        expect(bodies).toEqual([NEW_RUN, RESUME, NEW_RUN]);
      },
    );

    it("restart() is a new run, with it", async () => {
      const { wf, bodies } = await started({}, failed(), await form("run-2"));
      await wf.restart();
      expect(bodies).toEqual([NEW_RUN, NEW_RUN]);
    });

    it.each<[string, Partial<UseWfFormOptions>, string]>([
      ["a link", link, "link"],
      ["a saved run", persisted, "saved"],
    ])("%s: a start that resumes and fails has none on a retry", async (_, options, wfs) => {
      if (options === persisted) saveRun({ token: "saved" });
      const { wf, bodies } = await started(options, failed(wfs), failed(wfs), await form(wfs));
      await wf.retry();
      await wf.retry();
      const resume = { ...LINK, wfs };
      expect(bodies).toEqual([resume, resume, resume]);
    });
  });

  it("a submit that failed keeps its own on a retry", async () => {
    const down = { status: 200, body: { error: "Down", wfs: "link" } };
    const { wf, bodies } = await started(link, await form("link"), down, await form("link"));
    await wf.submit({ code: "1" });
    await wf.retry();
    const sent = { wfs: "link", input: { formData: { code: "1" } } };
    expect(bodies.slice(1)).toEqual([sent, sent]);
  });

  // WHY: the answers of one step went to the next one, which had failed after it.
  describe.each<[string, Partial<UseWfFormOptions>, object]>([
    ["body", {}, { wfs: "run-1" }],
    // The token is in the cookie, not in the answer.
    ["cookie", cookie, {}],
  ])("%s: a retry of a submit or an action that failed", (_, options, token) => {
    const down = (resend?: boolean) => {
      const { status, body } = failedAt(resend);
      return { status, body: { ...body, wfs: undefined, ...token } };
    };
    const formOf = () => form("wfs" in token ? "run-1" : undefined);

    it.each([
      ["submit", false],
      ["submit", true],
      ["submit", undefined],
      ["action", false],
      ["action", true],
      ["actionWithData", false],
      ["actionWithData", true],
      ["actionWithData", undefined],
    ] as const)("%s, `resendInput: %s`", async (method, resend) => {
      const { wf, bodies } = await started(options, await formOf(), down(resend), await formOf());
      const data = { code: "1" };
      if (method === "submit") await wf.submit(data);
      else await wf[method]("save", data);
      const sent = bodies[1];
      expect(sent).toHaveProperty("input");
      await wf.retry();
      expect(bodies[2]).toEqual(resend === false ? token : sent);
      expect(wf.error.value).toBeNull();
    });

    // WHY: the form of the step before stayed, and its Submit sent the old answers to the next one.
    it.each([
      ["goes with", false],
      ["stays with", true],
      ["stays with", undefined],
    ])("the form %s `resendInput: %s`", async (_, resend) => {
      const { wf } = await started(options, await formOf(), down(resend), await formOf());
      const { value: def } = wf.formDef;
      const { value: data } = wf.formData;
      const { value: key } = wf.formKey;
      await wf.submit({ code: "1" });
      expect(wf.error.value).toMatchObject({ message: "Down" });
      expect(wf.formDef.value).toBe(resend === false ? null : def);
      expect(wf.formData.value).toBe(resend === false ? null : data);
      await wf.retry();
      expect(wf.formDef.value).not.toBeNull();
      expect(wf.formKey.value).toBe(resend === false ? key + 1 : key);
    });

    it("the form stays when the request had no input: its step is the one that failed", async () => {
      const { wf } = await started(options, await formOf(), down(false));
      await wf.start();
      expect(wf.error.value).toMatchObject({ message: "Down" });
      expect(wf.formDef.value).not.toBeNull();
    });

    // Another tab finished the run: with cookie transport the server cleared the cookie they share.
    it("the run is over by the retry: expired, and a restart is a new run", async () => {
      const missing = { status: 400, body: { message: "Missing", code: "WF_MISSING" } };
      const over = "wfs" in token ? gone() : missing;
      const answers = [await formOf(), down(false), over, await formOf()];
      const { wf, bodies } = await started(options, ...answers);
      await wf.submit({ code: "1" });
      await wf.retry();
      expect(wf.expired.value).toBe(true);
      await wf.retry();
      expect(bodies.slice(2)).toEqual([token, NEW_RUN]);
      expect(wf.formDef.value).not.toBeNull();
    });

    it("the retry fails, too: the next has none either; a new submit has its own", async () => {
      const answers = [await formOf(), down(false), down(false), await formOf(), await formOf()];
      const { wf, bodies } = await started(options, ...answers);
      await wf.submit({ code: "1" });
      await wf.retry();
      await wf.retry();
      await wf.submit({ code: "2" });
      expect(bodies.slice(2)).toEqual([
        token,
        token,
        { ...token, input: { formData: { code: "2" } } },
      ]);
    });
  });

  it("submit() and the actions of a resumed run keep theirs", async () => {
    const step = await form("link");
    const { wf, bodies } = await started(link, step, step, step, step);
    await wf.submit({ code: "1" });
    await wf.action("resend");
    await wf.actionWithData("save", { code: "2" });
    expect(bodies.slice(1)).toEqual([
      { wfs: "link", input: { formData: { code: "1" } } },
      { wfs: "link", input: { action: "resend" } },
      { wfs: "link", input: { action: "save", formData: { code: "2" } } },
    ]);
  });
});
