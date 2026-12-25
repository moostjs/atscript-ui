import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { serializeAnnotatedType } from "@atscript/typescript/utils";
import { vi } from "vitest";

export {
  button,
  click,
  markupOf,
  render,
  settle,
  type,
} from "../../../react-form/src/__tests__/helpers";

export interface Answer {
  status?: number;
  body: Record<string, unknown>;
}

/** A step with `type` as its form. */
export function step(
  type: TAtscriptAnnotatedType,
  {
    token = "token",
    errors,
    context: passed,
  }: { token?: string; errors?: Record<string, string>; context?: Record<string, unknown> } = {},
): Answer {
  const context = errors ? { ...passed, errors } : { ...passed };
  const payload = serializeAnnotatedType(type);
  return { body: { inputRequired: { payload, transport: "http", context }, wfs: token } };
}

export const finish = (more: object = {}): Answer => ({ body: { finished: true, ...more } });
export const gone: Answer = { status: 410, body: { message: "Gone", code: "WF_EXPIRED" } };

/** A `fetch` that gives the answers in order, the last one again and again. */
export function server(...answers: Answer[]) {
  const requests: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
  const fetch = vi.fn(async (url: string, init: RequestInit) => {
    const { status = 200, body } = answers[Math.min(requests.length, answers.length - 1)]!;
    requests.push({ url, init, body: JSON.parse(init.body as string) });
    // Each answer is read anew: none has an object of the one before.
    return { ok: status < 400, status, json: async () => structuredClone(body) } as Response;
  });
  return { requests, fetch: fetch as unknown as typeof globalThis.fetch };
}
