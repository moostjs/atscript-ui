import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { getUiTexts } from "@atscript/ui";
import type { Mock } from "vitest";
import { vi } from "vitest";
import { createWfSession, type UseWfFormOptions, type WfSessionHost } from "../wf/session";

/** A started session: its workflow form, and the stop. */
export function startSession(opts: UseWfFormOptions, host?: Partial<WfSessionHost>) {
  const session = createWfSession(opts, { texts: getUiTexts(), ...host });
  return { result: session.wf, stop: session.start() };
}

/** Lets every answered request settle. */
export function flushPromises(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

// ── Server response builders ─────────────────────────────────

export function mockInputRequired(
  type: TAtscriptAnnotatedType,
  opts?: {
    errors?: Record<string, string>;
    context?: Record<string, unknown>;
    token?: string;
  },
) {
  const schema = serializeAnnotatedType(type);
  const context: Record<string, unknown> = { ...opts?.context };
  if (opts?.errors) context.errors = opts.errors;
  return {
    inputRequired: { payload: schema, transport: "http", context },
    wfs: opts?.token ?? "test-token",
  };
}

export function mockFinished(data?: Record<string, unknown>) {
  return { finished: true, ...data };
}

export function mockError(message: string, status?: number) {
  return { error: { message, status } };
}

// ── window.location stub ─────────────────────────────────────

const originalLocation = window.location;

export function stubLocationSearch(search: string) {
  Object.defineProperty(window, "location", {
    value: { ...originalLocation, search },
    writable: true,
    configurable: true,
  });
}

export function restoreLocation() {
  Object.defineProperty(window, "location", {
    value: originalLocation,
    writable: true,
    configurable: true,
  });
}

// ── Fetch mock ───────────────────────────────────────────────

export function mockFetch(
  responses: Array<Record<string, unknown> | (() => Record<string, unknown>)>,
) {
  let callIndex = 0;
  const calls: Array<{ url: string; init?: RequestInit; body: unknown }> = [];

  const fakeFetch = vi.fn(async (url: string, init?: RequestInit) => {
    const resp = responses[callIndex++];
    const data = typeof resp === "function" ? resp() : resp;
    calls.push({ url, init, body: init?.body ? JSON.parse(init.body as string) : undefined });
    return { ok: true, json: async () => data } as Response;
  }) as Mock;

  vi.stubGlobal("fetch", fakeFetch);

  return { calls, fetchMock: fakeFetch };
}

export function mockFetchError(status: number, message: string) {
  const calls: Array<{ url: string; body: unknown }> = [];

  const fakeFetch = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, body: init?.body ? JSON.parse(init.body as string) : undefined });
    return {
      ok: false,
      status,
      statusText: message,
      json: async () => ({ message }),
    } as unknown as Response;
  }) as Mock;

  vi.stubGlobal("fetch", fakeFetch);

  return { calls, fetchMock: fakeFetch };
}

// ── A server that answers in turn ────────────────────────────

/** `status` 0: a network error, the request got no answer. */
export type Answer = { status: number; body: unknown; headers?: Record<string, string> };
export const ok = (body: unknown): Answer => ({ status: 200, body });
export const gone = (extra?: Record<string, unknown>): Answer => ({
  status: 410,
  body: { message: "Gone", code: "WF_EXPIRED", ...extra },
});

export const offline: Answer = { status: 0, body: null };
/** A proxy that has nobody behind it: a page of its own, no JSON. */
export const ofProxy = (status = 502): Answer => ({ status, body: null });

export async function form(token?: string): Promise<Answer> {
  const { LoginForm } = await import("./fixtures/login-form.as");
  const { wfs, ...body } = mockInputRequired(LoginForm, { token });
  return ok(token ? { ...body, wfs } : body);
}

/** Answers the requests in turn, at once — or, with none left, when the spec does. */
export function server(...answers: Answer[]) {
  const bodies: Record<string, unknown>[] = [];
  const pending: ((answer: Answer) => void)[] = [];
  const signals: AbortSignal[] = [];
  const fetch = async (_url: string, init: RequestInit) => {
    bodies.push(JSON.parse(init.body as string));
    signals.push(init.signal!);
    const { status, body, headers } =
      answers.shift() ?? (await new Promise<Answer>((resolve) => pending.push(resolve)));
    if (!status) throw new Error("offline");
    const ok = status < 400;
    return { ok, status, headers: new Headers(headers), json: async () => body } as Response;
  };
  return { fetch: fetch as unknown as typeof globalThis.fetch, bodies, pending, signals };
}
