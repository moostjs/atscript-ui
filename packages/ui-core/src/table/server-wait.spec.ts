import { Client, ClientError } from "@atscript/db-client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { watch } from "../reactivity";
import { serverWaitOf } from "./server-wait";

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const refused = (status = 429, retryAfter?: number) =>
  new ClientError(status, {
    message: "Too many",
    statusCode: status,
    errors: [{ path: "", message: "Too many", params: { retryAfter } }],
  });

/** A read that is refused with `errors`, one after the other, and then answered; when it was sent. */
function setup(...errors: unknown[]) {
  const wait = serverWaitOf({} as never);
  const start = Date.now();
  const sent: number[] = [];
  const abort = new AbortController();
  const ask = async () => {
    sent.push(Date.now() - start);
    const error = errors.shift();
    if (error) throw error;
    return "answer";
  };
  return { wait, sent, abort, ask, read: () => wait.read(ask, abort.signal) };
}

it("asks again after one, two and four seconds, and then tells the last error", async () => {
  const last = refused();
  const { read, sent } = setup(refused(), refused(), refused(), last, refused());
  const answer = expect(read()).rejects.toBe(last);
  await vi.advanceTimersByTimeAsync(60_000);
  await answer;
  expect(sent).toEqual([0, 1000, 3000, 7000]);
});

it("waits as long as the server says, ten seconds at most", async () => {
  const { read, sent } = setup(refused(429, 3), refused(502, 0.5), refused(504, 120));
  const answer = read();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await answer).toBe("answer");
  expect(sent).toEqual([0, 3000, 3500, 13_500]);
});

it.each([429, 503])(
  "%s: the client of Atscript DB hands on the time of the header",
  async (status) => {
    const refusal = new Response("busy", { status, headers: { "Retry-After": "4" } });
    const client = new Client("/", { fetch: async () => refusal });
    const error = await client.query().catch((found: unknown) => found);
    const { read, sent } = setup(error);
    const answer = read();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(await answer).toBe("answer");
    expect(sent).toEqual([0, 4000]);
  },
);

// WHY: a service of its own names no time, or in its own words: it waits as before.
it("an error without entries, or with one that is no number, waits its own time", async () => {
  const odata = Object.assign(new Error("Too many"), { status: 429 });
  const other = Object.assign(new Error("Too many"), {
    status: 429,
    errors: [{ path: "", message: "Too many", params: { retryAfter: "soon" } }],
  });
  const { read, sent } = setup(odata, other);
  const answer = read();
  await vi.advanceTimersByTimeAsync(60_000);
  await answer;
  expect(sent).toEqual([0, 1000, 3000]);
});

it("any other error is told at once, a 502 or 503 without a time as well", async () => {
  for (const error of [
    refused(502),
    refused(503),
    refused(500, 1),
    new Error("no connection"),
    undefined,
  ]) {
    const { wait, abort } = setup();
    const ask = vi.fn(() => Promise.reject(error));
    await expect(wait.read(ask, abort.signal)).rejects.toBe(error);
    expect([ask.mock.calls.length, wait.isWaiting()]).toEqual([1, false]);
  }
});

it("while one waits, the others are not sent; together they wait once", async () => {
  const { wait, read, sent } = setup(refused(), refused());
  const over = vi.fn();
  wait.onEnd(over);
  const both = Promise.all([read(), read()]);
  await vi.advanceTimersByTimeAsync(0);
  expect([sent, wait.isWaiting()]).toEqual([[0, 0], true]);
  const third = read();
  await vi.advanceTimersByTimeAsync(999);
  expect([sent.length, over.mock.calls.length]).toEqual([2, 0]);
  await vi.advanceTimersByTimeAsync(1);
  expect(await both).toEqual(["answer", "answer"]);
  expect(await third).toBe("answer");
  expect(sent).toEqual([0, 0, 1000, 1000, 1000]);
  expect(over).toHaveBeenCalledTimes(1);
});

it("an abort ends the wait at once, and nobody waits after the last one", async () => {
  const { wait, read, abort, sent, ask } = setup(refused(429, 9));
  const answer = expect(read()).rejects.toBe("changed");
  await vi.advanceTimersByTimeAsync(10);
  abort.abort("changed");
  await answer;
  expect([wait.isWaiting(), vi.getTimerCount()]).toEqual([false, 0]);
  // What is asked for now goes at once.
  expect(await wait.read(ask, new AbortController().signal)).toBe("answer");
  expect(sent).toEqual([0, 10]);
});

// WHY: of 75 groups each would have waited seven seconds, one bundle after the other.
it("a server that refuses all is not waited for again by each of many", async () => {
  const { wait, sent, abort } = setup();
  const start = Date.now();
  const ask = async () => {
    sent.push(Date.now() - start);
    throw refused(429, 10);
  };
  const run = (async () => {
    for (let i = 0; i < 5; i++) await wait.read(ask, abort.signal).catch(() => {});
  })();
  await vi.advanceTimersByTimeAsync(100_000);
  await run;
  expect(sent).toEqual([0, 10_000, 20_000, 30_000, 30_000, 30_000, 30_000, 30_000]);
  // Later it is worth another try.
  const later = wait.read(ask, abort.signal).catch(() => {});
  await vi.advanceTimersByTimeAsync(100_000);
  await later;
  expect(sent).toHaveLength(12);
});

it("tells the user after two seconds, once, and not of a short wait", async () => {
  const { wait, read } = setup(refused(429, 6), refused(429, 1));
  const said: [number, boolean][] = [];
  const start = Date.now();
  watch(wait.isBusy, (is) => void said.push([Date.now() - start, is]), { flush: "sync" });
  const answer = read();
  await vi.advanceTimersByTimeAsync(60_000);
  await answer;
  // The second wait goes on from the first one.
  expect(said).toEqual([
    [2000, true],
    [7000, false],
  ]);

  const short = setup(refused(429, 1.9));
  watch(short.wait.isBusy, () => void said.push([0, true]), { flush: "sync" });
  const second = short.read();
  await vi.advanceTimersByTimeAsync(60_000);
  await second;
  expect(said).toHaveLength(2);
});

it("the server is busy no more after a cancel, or when it refuses for good", async () => {
  const { wait, read, abort } = setup(refused(429, 9));
  const answer = expect(read()).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(3000);
  expect(wait.isBusy.value).toBe(true);
  abort.abort();
  await answer;
  expect(wait.isBusy.value).toBe(false);

  const never = setup(refused(), refused(), refused(), refused());
  const failed = expect(never.read()).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(6900);
  expect(never.wait.isBusy.value).toBe(true);
  await vi.advanceTimersByTimeAsync(200);
  await failed;
  expect(never.wait.isBusy.value).toBe(false);
});
