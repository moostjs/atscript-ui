import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, reactive } from "vue";
import type { UseWfFormOptions } from "./session";
import {
  flushPromises,
  mockFetch,
  mockFetchError,
  mockInputRequired,
  mockFinished,
  mockError,
  startSession,
  restoreLocation,
  stubLocationSearch,
} from "../__tests__/wf-helpers";

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createWfSession", () => {
  it("auto-starts and processes inputRequired response", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([mockInputRequired(LoginForm, { token: "tok1" })]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({ wfid: "auth/login" });
    expect(result.formDef.value).not.toBeNull();
    expect(result.formDef.value!.fields).toHaveLength(2);
    expect(result.formData.value).not.toBeNull();
    expect(result.loading.value).toBe(false);
    expect(result.finished.value).toBe(false);
    expect(result.error.value).toBeNull();
  });

  it("autoStart: false does not fetch on a start", async () => {
    const { calls } = mockFetch([]);
    startSession({ path: "/api/wf", name: "test", autoStart: false });
    await flushPromises();
    expect(calls).toHaveLength(0);
  });

  it("sends initial input with start request", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([mockInputRequired(LoginForm)]);

    startSession({ path: "/api/wf", name: "auth/login", input: { hint: "prefill" } });
    await flushPromises();

    expect(calls[0]!.body).toEqual({
      wfid: "auth/login",
      input: { formData: { hint: "prefill" } },
    });
  });

  it("submit() sends POST with { wfs, input }", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      mockFinished({ userId: 42 }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    await result.submit({ username: "alice", password: "secret" });
    await flushPromises();

    expect(calls).toHaveLength(2);
    expect(calls[1]!.body).toEqual({
      wfs: "tok1",
      input: { formData: { username: "alice", password: "secret" } },
    });
    expect(result.finished.value).toBe(true);
    expect(result.response.value).toMatchObject({ finished: true, userId: 42 });
    expect(result.formDef.value).toBeNull();
  });

  it("action() sends POST with { wfs, action } (no input)", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      mockInputRequired(LoginForm, { token: "tok2" }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    await result.action("resend");
    await flushPromises();

    expect(calls[1]!.body).toEqual({ wfs: "tok1", input: { action: "resend" } });
  });

  it("actionWithData() sends POST with { wfs, input, action }", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      mockInputRequired(LoginForm, { token: "tok2" }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    await result.actionWithData("saveDraft", { username: "alice" });
    await flushPromises();

    expect(calls[1]!.body).toEqual({
      wfs: "tok1",
      input: { action: "saveDraft", formData: { username: "alice" } },
    });
  });

  it("extracts errors from context.errors into errors ref", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    mockFetch([
      mockInputRequired(LoginForm, {
        errors: { username: "Required", password: "Too short" },
        context: { passwordRules: ["min 8 chars"] },
      }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    expect(result.errors.value).toEqual({ username: "Required", password: "Too short" });
    expect(result.formContext.value).toEqual({ passwordRules: ["min 8 chars"] });
    expect(result.formContext.value).not.toHaveProperty("errors");
  });

  it("handles server error responses", async () => {
    mockFetch([mockError("Workflow not found", 404)]);

    const { result } = startSession({ path: "/api/wf", name: "bad" });
    await flushPromises();

    expect(result.error.value).toEqual({
      message: "Workflow not found",
      status: 404,
      body: { message: "Workflow not found", status: 404 },
    });
    expect(result.formDef.value).toBeNull();
  });

  it("handles HTTP error (non-ok response)", async () => {
    mockFetchError(500, "Internal Server Error");

    const { result } = startSession({ path: "/api/wf", name: "test" });
    await flushPromises();

    expect(result.error.value).toEqual({
      message: "Internal Server Error",
      status: 500,
      body: { message: "Internal Server Error" },
    });
  });

  it("handles network errors", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("Network failure");
      }),
    );

    const { result } = startSession({ path: "/api/wf", name: "test" });
    await flushPromises();

    expect(result.error.value).toEqual({ message: "Network failure" });
  });

  it.each(["Failed to fetch", "Load failed", "NetworkError when attempting to fetch resource."])(
    "says that there is no connection, not %j",
    async (words) => {
      vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError(words)));
      const { result } = startSession({ path: "/api/wf", name: "test" });
      await flushPromises();
      expect(result.error.value).toEqual({
        message: "The server did not answer. Check your connection, then try again.",
      });
    },
  );

  // WHY: the `fetch` of an app gave up after its own time limit, and the form ended without a word.
  it.each(["AbortError", "TimeoutError"])(
    "a %s that is not ours is told as a request without an answer; Retry sends it again",
    async (name) => {
      const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
      const { calls, fetchMock } = mockFetch([
        mockInputRequired(LoginForm, { token: "a" }),
        mockInputRequired(LoginForm, { token: "b" }),
      ]);
      const { result } = startSession({ path: "/api/wf", name: "test" });
      await flushPromises();
      fetchMock.mockRejectedValueOnce(new DOMException("The operation was aborted.", name));
      await result.submit({ username: "ann" });
      const message = "The server did not answer. Check your connection, then try again.";
      expect(result.error.value).toEqual({ message });
      expect([result.loading.value, result.token.value]).toEqual([false, "a"]);
      await result.retry();
      expect([result.error.value, result.token.value]).toEqual([null, "b"]);
      expect(calls.at(-1)!.body).toMatchObject({
        wfs: "a",
        input: { formData: { username: "ann" } },
      });
    },
  );

  it.each([
    ["its body is given up", () => new DOMException("no", "AbortError")],
    ["its body breaks off", () => new TypeError("network error")],
  ])(
    "an answer of which %s is none: the token stays, and so does its next try",
    async (_, error) => {
      const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
      const { fetchMock } = mockFetch([mockInputRequired(LoginForm, { token: "a" })]);
      const { result } = startSession({ path: "/api/wf", name: "test" });
      await flushPromises();
      fetchMock.mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: () => Promise.reject(error()),
      });
      await result.submit({});
      expect(result.error.value).toMatchObject({
        message: expect.stringContaining("The server did not answer."),
      });
      expect([result.loading.value, result.token.value]).toEqual([false, "a"]);
      // The server may be at work with it: the first 410 is not final.
      const gone = { ok: false, status: 410, json: async () => ({ code: "WF_EXPIRED" }) };
      fetchMock.mockResolvedValue(gone);
      await result.retry();
      expect(result.expired.value).toBe(false);
      await result.retry();
      expect(result.expired.value).toBe(true);
    },
  );

  it("our own abort is silent, whatever the `fetch` of the app makes of it", async () => {
    const fetch = ((_: string, { signal }: RequestInit) =>
      new Promise((_resolve, reject) => {
        signal!.addEventListener("abort", () => reject(new TypeError("Failed to fetch")));
      })) as unknown as typeof globalThis.fetch;
    const { result, stop } = startSession({ path: "/api/wf", name: "test", fetch });
    stop();
    await flushPromises();
    expect([result.error.value, result.loading.value]).toEqual([null, false]);
  });

  it("retry() re-sends last request", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    let callCount = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, _init?: RequestInit) => {
        callCount++;
        if (callCount === 1) {
          return {
            ok: false,
            status: 500,
            statusText: "Error",
            json: async () => ({ message: "Error" }),
          };
        }
        return { ok: true, json: async () => mockInputRequired(LoginForm) };
      }),
    );

    const { result } = startSession({ path: "/api/wf", name: "test" });
    await flushPromises();
    expect(result.error.value).toBeTruthy();

    await result.retry();
    await flushPromises();
    expect(result.error.value).toBeNull();
    expect(result.formDef.value).not.toBeNull();
  });

  it("loading toggles during requests", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    let resolveResponse!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(
        () =>
          new Promise((resolve) => {
            resolveResponse = resolve;
          }),
      ),
    );

    const { result } = startSession({ path: "/api/wf", name: "test" });
    await nextTick();
    expect(result.loading.value).toBe(true);

    resolveResponse({ ok: true, json: async () => mockInputRequired(LoginForm) });
    await flushPromises();
    expect(result.loading.value).toBe(false);
  });

  it("token updates across round-trips", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      mockInputRequired(LoginForm, { token: "tok2" }),
      mockFinished(),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "test" });
    await flushPromises();

    await result.submit({ username: "a" });
    await flushPromises();
    expect(calls[1]!.body).toHaveProperty("wfs", "tok1");

    await result.submit({ username: "b" });
    await flushPromises();
    expect(calls[2]!.body).toHaveProperty("wfs", "tok2");
  });

  it("cookie transport: no token in body, credentials include", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([mockInputRequired(LoginForm)]);

    startSession({ path: "/api/wf", name: "test", tokenTransport: "cookie" });
    await flushPromises();

    expect(calls[0]!.body).not.toHaveProperty("wfs");
    expect(calls[0]!.init?.credentials).toBe("include");
  });

  it("custom tokenName and wfidName", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([{ ...mockInputRequired(LoginForm), myToken: "custom-tok" }]);

    const { result } = startSession({
      path: "/api/wf",
      name: "myflow",
      tokenName: "myToken",
      wfidName: "flowId",
    });
    await flushPromises();

    expect(calls[0]!.body).toEqual({ flowId: "myflow" });

    await result.submit({ x: 1 });
    await flushPromises();
    expect(calls[1]!.body).toHaveProperty("myToken", "custom-tok");
  });

  it("multi-step: login form → MFA form → finished", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { MfaForm } = await import("../__tests__/fixtures/mfa-form.as");

    mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      mockInputRequired(MfaForm, { token: "tok2" }),
      mockFinished({ success: true }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    expect(result.formDef.value!.fields).toHaveLength(2);

    await result.submit({ username: "alice", password: "pass" });
    await flushPromises();
    expect(result.formDef.value!.fields).toHaveLength(1);
    expect(result.finished.value).toBe(false);

    await result.submit({ code: "123456" });
    await flushPromises();
    expect(result.finished.value).toBe(true);
    expect(result.formDef.value).toBeNull();
  });

  it("handles unexpected response format", async () => {
    mockFetch([{ something: "unexpected" }]);

    const { result } = startSession({ path: "/api/wf", name: "test" });
    await flushPromises();

    expect(result.error.value).toEqual({ message: "Unexpected response format" });
  });

  it("finishedPayload surfaces the typed envelope on finish", async () => {
    // WHY: typed accessor lets new code reach `next.trigger` without `any` casts.
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      {
        finished: true,
        data: { userId: 42 },
        next: { trigger: "manual", primary: { label: "OK", action: { type: "dismiss" } } },
      },
    ]);
    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    await result.submit({ username: "a", password: "b" });
    await flushPromises();
    expect(result.finishedPayload.value).not.toBeNull();
    expect(result.finishedPayload.value!.next?.trigger).toBe("manual");
    expect(result.finishedPayload.value!.data).toEqual({ userId: 42 });
  });

  it.each([[{ sent: true, outlet: "email" }], [{ waiting: true }]])(
    "finishedPayload stays null on the outlet pause %j",
    async (answer) => {
      // WHY: outlet pause ≠ terminal envelope per Phase 2 contract.
      mockFetch([answer]);
      const { result } = startSession({ path: "/api/wf", name: "test" });
      await flushPromises();
      expect(result.error.value).toBeNull();
      expect(result.finished.value).toBe(true);
      expect(result.finishedPayload.value).toBeNull();
    },
  );

  it("finishedPayload stays null while form is rendered", async () => {
    // WHY: only a `finished: true` response should populate the typed accessor.
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm)]);
    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    expect(result.finishedPayload.value).toBeNull();
  });

  // WHY: the finish of the run before stayed next to the step of the new one, and a finish screen
  // of the app's own still showed it.
  it("a new run has neither the response nor the finish of the last one", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const step = mockInputRequired(LoginForm, { token: "tok" });
    mockFetch([mockFinished(), step, mockFinished(), step]);
    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    expect(result.finishedPayload.value).not.toBeNull();

    const restarted = result.restart();
    expect([result.response.value, result.finishedPayload.value]).toEqual([null, null]);
    await restarted;

    await result.submit({});
    expect(result.finishedPayload.value).not.toBeNull();
    await result.start();
    expect(result.formDef.value).not.toBeNull();
    expect([result.response.value, result.finishedPayload.value]).toEqual([null, null]);
  });

  // WHY: the screen of the last finish stayed while the new run was asked for, and a second equal
  // finish was no change: its redirect never ran.
  it("`start()` after a finish clears it at once, and a second equal finish is told again", async () => {
    mockFetch([mockFinished(), mockFinished()]);
    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    const first = result.finishedPayload.value;
    expect(first).not.toBeNull();

    const started = result.start();
    expect([result.finished.value, result.response.value, result.finishedPayload.value]).toEqual([
      false,
      null,
      null,
    ]);
    await started;
    expect(result.finished.value).toBe(true);
    expect(result.finishedPayload.value).toEqual(first);
    expect(result.finishedPayload.value).not.toBe(first);
  });

  it("custom fetch override is used instead of global fetch", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const globalSpy = vi.fn();
    vi.stubGlobal("fetch", globalSpy);

    const customFetch = vi.fn(
      async () =>
        ({
          ok: true,
          json: async () => mockInputRequired(LoginForm, { token: "tok1" }),
        }) as Response,
    );

    startSession({
      path: "/api/wf",
      name: "auth/login",
      fetch: customFetch as unknown as typeof fetch,
    });
    await flushPromises();

    expect(customFetch).toHaveBeenCalledTimes(1);
    expect(globalSpy).not.toHaveBeenCalled();
  });
});

// Why: the client followed a token that changed between pauses but never told
// the app, so a page started from a link kept the link's token in its URL and
// resent it after a reload — once the server rotates the token, that run is lost.
describe("createWfSession — token", () => {
  it("starts as initialToken and follows each answer's wfs", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    mockFetch([
      mockInputRequired(LoginForm, { token: "link" }),
      mockInputRequired(LoginForm, { token: "rotated" }),
    ]);

    const { result } = startSession({
      path: "/api/wf",
      name: "users/invite",
      initialToken: "link",
      autoStart: false,
    });
    expect(result.token.value).toBe("link");

    await result.start();
    await flushPromises();
    expect(result.token.value).toBe("link");

    await result.submit({ username: "a" });
    await flushPromises();
    expect(result.token.value).toBe("rotated");
  });

  it("is cleared when the run finishes, so a later start() begins a new run", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      mockFinished(),
      mockInputRequired(LoginForm, { token: "tok2" }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    expect(result.token.value).toBe("tok1");

    await result.submit({ username: "a" });
    await flushPromises();
    expect(result.token.value).toBeUndefined();

    await result.start();
    await flushPromises();
    expect(calls[2]!.body).toEqual({ wfid: "auth/login" });
  });

  it.each([
    [
      "without a wfs (the token went out of band) clears it",
      { sent: true, outlet: "email" },
      undefined,
    ],
    ["whose outlet gave no response clears it", { waiting: true }, undefined],
    ["with a wfs (in band) keeps that one", { outlet: "awaiting-payment", wfs: "pay" }, "pay"],
  ])("an outlet pause %s", async (_, answer, expected) => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm, { token: "tok1" }), answer]);

    const { result } = startSession({ path: "/api/wf", name: "users/invite" });
    await flushPromises();
    await result.submit({ username: "a" });
    await flushPromises();

    expect(result.finished.value).toBe(true);
    expect(result.token.value).toBe(expected);
  });

  it("a refused answer keeps the token, unless it carries a fresh one", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const answers = [
      { ok: true, status: 200, body: mockInputRequired(LoginForm, { token: "tok1" }) },
      { ok: false, status: 409, body: { message: "Taken" } },
      { ok: false, status: 400, body: { message: "Try again", wfs: "fresh" } },
    ];
    let i = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const { ok, status, body } = answers[i++]!;
        return { ok, status, json: async () => body } as unknown as Response;
      }),
    );

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    await result.submit({ username: "a" });
    await flushPromises();
    expect(result.error.value).toMatchObject({ status: 409 });
    expect(result.token.value).toBe("tok1");

    await result.submit({ username: "a" });
    await flushPromises();
    expect(result.token.value).toBe("fresh");
  });

  it("stays undefined with cookie transport (the cookie is the token)", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "in-body" }),
      mockFinished(),
    ]);

    const { result } = startSession({
      path: "/api/wf",
      name: "users/invite",
      tokenTransport: "cookie",
      initialToken: "link",
    });
    expect(result.token.value).toBeUndefined();
    await flushPromises();
    // The link token still rides the start request, once.
    expect(calls[0]!.body).toEqual({ wfid: "users/invite", wfs: "link" });
    expect(result.token.value).toBeUndefined();

    await result.submit({ username: "a" });
    await flushPromises();
    expect(calls[1]!.body).not.toHaveProperty("wfs");
    expect(result.token.value).toBeUndefined();
  });

  it("start() after an out-of-band outlet pause begins a new run", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "tok1" }),
      { sent: true, outlet: "email" },
      mockInputRequired(LoginForm, { token: "tok2" }),
    ]);

    const { result } = startSession({ path: "/api/wf", name: "users/invite" });
    await flushPromises();
    await result.submit({ username: "a" });
    await flushPromises();
    await result.start();
    await flushPromises();

    expect(calls[2]!.body).toEqual({ wfid: "users/invite" });
  });

  // Why: start() put the link token back, so a start() during or after the run
  // resent a link the server had rotated away, and `token` reported that dead link.
  it("the link token is used up once answered: start() mid-run resumes the current pause", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "link" }),
      mockInputRequired(LoginForm, { token: "rotated" }),
      mockInputRequired(LoginForm, { token: "rotated" }),
    ]);

    const { result } = startSession({
      path: "/api/wf",
      name: "users/invite",
      initialToken: "link",
    });
    await flushPromises();
    expect(calls[0]!.body).toEqual({ wfid: "users/invite", wfs: "link" });
    await result.submit({ username: "a" });
    await flushPromises();

    await result.start({ hint: "x" });
    await flushPromises();
    expect(calls[2]!.body).toEqual({
      wfid: "users/invite",
      wfs: "rotated",
    });
    expect(result.token.value).toBe("rotated");
  });

  it("the link token is used up once answered: start() after a finish begins a new run", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "link" }),
      mockFinished(),
      mockInputRequired(LoginForm, { token: "tok2" }),
    ]);

    const { result } = startSession({
      path: "/api/wf",
      name: "users/invite",
      initialToken: "link",
    });
    await flushPromises();
    await result.submit({ username: "a" });
    await flushPromises();

    await result.start();
    await flushPromises();
    expect(calls[2]!.body).toEqual({ wfid: "users/invite" });
    expect(result.token.value).toBe("tok2");
  });

  it("a reactive initialToken that changes value is used by the next start()", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([
      mockInputRequired(LoginForm, { token: "link-1" }),
      mockFinished(),
      mockInputRequired(LoginForm, { token: "link-2" }),
    ]);
    const opts = reactive<UseWfFormOptions>({
      path: "/api/wf",
      name: "users/invite",
      initialToken: "link-1",
    });

    const { result } = startSession(opts);
    await flushPromises();
    await result.submit({ username: "a" });
    await flushPromises();

    opts.initialToken = "link-2";
    await result.start();
    await flushPromises();
    expect(calls[2]!.body).toEqual({ wfid: "users/invite", wfs: "link-2" });
    expect(result.token.value).toBe("link-2");
  });

  it("an unanswered start keeps the link token: retry() resends it", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const bodies: unknown[] = [];
    let i = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(init?.body as string));
        if (i++ === 0) throw new Error("offline");
        return { ok: true, json: async () => mockInputRequired(LoginForm, { token: "link" }) };
      }),
    );

    const { result } = startSession({
      path: "/api/wf",
      name: "users/invite",
      initialToken: "link",
    });
    await flushPromises();
    expect(result.error.value).toEqual({ message: "offline" });

    await result.retry();
    await flushPromises();
    expect(bodies[1]).toEqual({ wfid: "users/invite", wfs: "link" });
  });

  it("a network error keeps the token", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const bodies: unknown[] = [];
    let i = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (_url: string, init?: RequestInit) => {
        bodies.push(JSON.parse(init?.body as string));
        if (i++ === 1) throw new Error("offline");
        return { ok: true, json: async () => mockInputRequired(LoginForm, { token: "tok1" }) };
      }),
    );

    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();
    await result.submit({ username: "a" });
    await flushPromises();
    expect(result.error.value).toEqual({ message: "offline" });
    expect(result.token.value).toBe("tok1");

    await result.retry();
    await flushPromises();
    expect(bodies[2]).toMatchObject({ wfs: "tok1" });
  });

  it("cookie transport: a second start() does not resend the link token", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const { calls } = mockFetch([mockInputRequired(LoginForm), mockInputRequired(LoginForm)]);

    const { result } = startSession({
      path: "/api/wf",
      name: "users/invite",
      tokenTransport: "cookie",
      initialToken: "link",
    });
    await flushPromises();
    expect(calls[0]!.body).toEqual({ wfid: "users/invite", wfs: "link" });

    await result.start();
    await flushPromises();
    expect(calls[1]!.body).toEqual({ wfid: "users/invite" });
  });

  describe("query transport", () => {
    afterEach(() => restoreLocation());

    it("is seeded from the URL and follows answers from there", async () => {
      const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
      stubLocationSearch("?wfs=from-url");
      const { calls } = mockFetch([
        mockInputRequired(LoginForm, { token: "from-url" }),
        mockInputRequired(LoginForm, { token: "rotated" }),
      ]);

      const { result } = startSession({
        path: "/api/wf",
        name: "users/invite",
        tokenTransport: "query",
        autoStart: false,
      });
      expect(result.token.value).toBe("from-url");

      await result.start();
      await flushPromises();
      expect(calls[0]!.body).toEqual({ wfid: "users/invite", wfs: "from-url" });
      await result.submit({ username: "a" });
      await flushPromises();
      expect(result.token.value).toBe("rotated");
    });
  });
});

// Why: with cookie transport a start sends `{ wfid }` + the cookie; while another
// request of the run is in flight its state is consumed, the server reads the
// cookie as no token and starts a second run — aborting the fetch doesn't stop it.
describe("createWfSession — a start never races an in-flight request (cookie transport)", () => {
  async function racing(tokenTransport: "body" | "cookie") {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const inits: RequestInit[] = [];
    const settle: Array<() => void> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        inits.push(init);
        const answer = { ok: true, json: async () => mockInputRequired(LoginForm, { token: "t" }) };
        if (inits.length === 1) return Promise.resolve(answer);
        return new Promise((resolve) => settle.push(() => resolve(answer)));
      }),
    );
    const { result } = startSession({ path: "/api/wf", name: "auth/login", tokenTransport });
    await flushPromises();
    void result.submit({ username: "a" });
    await flushPromises();
    return { result, inits, settle };
  }

  it("cookie: start() waits for the submit in flight, then goes", async () => {
    const { result, inits, settle } = await racing("cookie");

    const started = result.start();
    await flushPromises();
    expect(inits).toHaveLength(2);
    expect(inits[1]!.signal!.aborted).toBe(false);

    settle[0]!();
    await flushPromises();
    expect(inits).toHaveLength(3);
    expect(JSON.parse(inits[2]!.body as string)).toEqual({ wfid: "auth/login" });
    settle[1]!();
    await started;
  });

  it("cookie: retry() of a start in flight waits for it too", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const inits: RequestInit[] = [];
    const settle: Array<() => void> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        inits.push(init);
        return new Promise((resolve) =>
          settle.push(() => resolve({ ok: true, json: async () => mockInputRequired(LoginForm) })),
        );
      }),
    );
    const { result } = startSession({
      path: "/api/wf",
      name: "auth/login",
      tokenTransport: "cookie",
    });
    await flushPromises();
    expect(inits).toHaveLength(1);

    const retried = result.retry();
    await flushPromises();
    expect(inits).toHaveLength(1);

    settle[0]!();
    await flushPromises();
    expect(inits).toHaveLength(2);
    settle[1]!();
    await retried;
  });

  it("body: start() still aborts the request in flight and goes at once", async () => {
    const { result, inits, settle } = await racing("body");

    const started = result.start();
    await flushPromises();
    expect(inits).toHaveLength(3);
    expect(inits[1]!.signal!.aborted).toBe(true);
    settle[1]!();
    await started;
  });
});

describe("createWfSession — loading follows the current request", () => {
  it("a request aborted by a newer one leaves loading on until the newer one settles", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const settle: Array<() => void> = [];
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        const answer = { ok: true, json: async () => mockInputRequired(LoginForm, { token: "t" }) };
        if (calls++ === 0) return Promise.resolve(answer);
        // As a real fetch: an abort rejects it with an AbortError.
        return new Promise((resolve, reject) => {
          init.signal!.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
          settle.push(() => resolve(answer));
        });
      }),
    );
    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    const first = result.submit({ username: "a" });
    await flushPromises();
    expect(result.loading.value).toBe(true);
    const second = result.submit({ username: "b" });
    await first;
    await flushPromises();
    expect(result.loading.value).toBe(true);

    settle[1]!();
    await second;
    expect(result.loading.value).toBe(false);
  });

  it("a request aborted while its answer is read sets no error: the newer request's finish shows", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    let finish!: () => void;
    let calls = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn((_url: string, init: RequestInit) => {
        const call = calls++;
        if (call === 0) {
          return Promise.resolve({ ok: true, json: async () => mockInputRequired(LoginForm) });
        }
        if (call === 1) {
          // Headers in, the body read still running when a newer request aborts it.
          const json = () =>
            new Promise((_resolve, reject) => {
              init.signal!.addEventListener("abort", () =>
                reject(new DOMException("aborted", "AbortError")),
              );
            });
          return Promise.resolve({ ok: true, json });
        }
        return new Promise((resolve) => {
          finish = () => resolve({ ok: true, json: async () => mockFinished() });
        });
      }),
    );
    const { result } = startSession({ path: "/api/wf", name: "auth/login" });
    await flushPromises();

    const first = result.submit({ username: "a" });
    await flushPromises();
    const second = result.submit({ username: "b" });
    await first;
    expect(result.error.value).toBeNull();

    finish();
    await second;
    expect(result.error.value).toBeNull();
    expect(result.finished.value).toBe(true);
  });
});
