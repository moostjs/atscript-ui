import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fromDevice, noAnswer, setBrowserOnline } from "./__tests__/dom-helpers";
import {
  createNetworkWatch,
  isByLoss,
  isCut,
  isOffline,
  isWithoutAnswer,
  learn,
  offlineRetry,
  renewals,
  retryNow,
} from "./network";
import { startUnits } from "./units";

let stops: (() => void)[] = [];
/** Follows the network until the end of the test. */
function follow(ask?: () => Promise<unknown>): () => void {
  const stop = createNetworkWatch(ask).start();
  stops.push(stop);
  return stop;
}
const fails = (error: unknown) => learn(Promise.reject(error)).catch(() => {});
const answers = () => learn(Promise.resolve({}));
/** A request whose answer the test gives later. */
function held() {
  let resolve!: (answer: object) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<object>((...both) => ([resolve, reject] = both));
  return { promise, resolve, reject };
}
const there = () => vi.fn(async (): Promise<unknown> => ({}));
const gone = () => vi.fn(async (): Promise<unknown> => Promise.reject(noAnswer()));
const later = (ms: number) => vi.advanceTimersByTimeAsync(ms);
function setHidden(isHidden: boolean): void {
  Object.defineProperty(document, "visibilityState", {
    configurable: true,
    get: () => (isHidden ? "hidden" : "visible"),
  });
  document.dispatchEvent(new Event("visibilitychange"));
}

beforeEach(() => {
  vi.useFakeTimers();
  stops = [];
});
afterEach(() => {
  setBrowserOnline(true);
  setHidden(false);
  // A unit may have been stopped by the test.
  for (const stop of new Set(stops)) stop();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("what a request says", () => {
  it.each([
    ["nothing answered", noAnswer(), true],
    ["fetch in Chrome", new TypeError("Failed to fetch"), true],
    ["fetch in Safari", new TypeError("Load failed"), true],
    [
      "a service worker in Safari whose own fetch failed",
      new TypeError("FetchEvent.respondWith received an error: TypeError: Load failed"),
      true,
    ],
    [
      "one that answers with `Response.error()`",
      new TypeError("Response served by service worker is an error"),
      true,
    ],
    [
      "a module in Chrome",
      new TypeError("Failed to fetch dynamically imported module: http://x/a.js"),
      false,
    ],
    ["a mistake of the app", new TypeError("x is not a function"), false],
    ["the `fetch` of the app gave up", new DOMException("no", "AbortError"), true],
    ["the same, as the client says it", Object.assign(noAnswer(), { aborted: true }), true],
    ["the time of `AbortSignal.timeout()` is over", new DOMException("no", "TimeoutError"), true],
    ["500", Object.assign(new Error("x"), { status: 500 }), false],
    ["429", Object.assign(new Error("x"), { status: 429 }), false],
    ["502, and nobody can be asked", Object.assign(new Error("x"), { status: 502 }), false],
    ["no error", undefined, false],
  ])("%s", async (_, error, isLost) => {
    follow();
    expect(isWithoutAnswer(error)).toBe(isLost);
    await fails(error);
    expect([isOffline(), isCut()]).toEqual([isLost, isLost]);
  });

  it("offline until the next answer, also until one that is an error", async () => {
    follow();
    await fails(noAnswer());
    await answers();
    expect(isOffline()).toBe(false);
    await later(120_000);
    await fails(noAnswer());
    await fails(Object.assign(new Error("x"), { status: 403 }));
    expect(isOffline()).toBe(false);
  });

  // WHY: rows that came while the connection broke took the note about it away, and nothing asked again.
  it.each([
    ["the browser says so", async () => setBrowserOnline(false)],
    ["a request fails", async () => void (await fails(noAnswer()))],
  ])("what was asked before the loss is no sign of the server: %s", async (_, lose) => {
    const ask = vi.fn(async () => Promise.reject(noAnswer()));
    follow(ask);
    const late = held();
    const refused = held();
    void learn(late.promise);
    void learn(refused.promise).catch(() => {});
    await lose();
    late.resolve({});
    refused.reject(Object.assign(new Error("x"), { status: 500 }));
    await later(0);
    expect(isOffline()).toBe(true);
    // One that is asked now is.
    await answers();
    expect(isOffline()).toBe(false);
  });

  it("while offline a failure is no new loss: what was asked since then still counts", async () => {
    follow();
    await fails(noAnswer());
    const slow = held();
    void learn(slow.promise);
    await fails(noAnswer());
    slow.resolve({});
    await later(0);
    expect(isOffline()).toBe(false);
  });

  it("one that was cancelled here says nothing, and nobody is asked", async () => {
    const ask = there();
    follow(ask);
    const abort = new AbortController();
    const request = held();
    const failed = learn(request.promise, { signal: abort.signal });
    abort.abort();
    request.reject(abort.signal.reason);
    await expect(failed).rejects.toBe(abort.signal.reason);
    expect([isOffline(), ask.mock.calls.length]).toEqual([false, 0]);
    // Its signal is there, but somebody else has given up.
    const { signal } = new AbortController();
    await learn(Promise.reject(new DOMException("no", "AbortError")), { signal }).catch(() => {});
    expect([isOffline(), ask.mock.calls.length]).toEqual([false, 1]);
  });

  it("the success of a query of the app says nothing: its rows may come from anywhere", async () => {
    follow();
    await fails(noAnswer());
    await learn(Promise.resolve({}), { isOther: true });
    expect(isOffline()).toBe(true);
  });
});

// WHY: a chart that an ad blocker stops took the whole page offline, and each answer of the others
// brought it back: everything was loaded again, without end.
describe("one request without an answer", () => {
  it("is an error of its own when the server answers a question", async () => {
    const ask = there();
    follow(ask);
    await expect(learn(Promise.reject(noAnswer()))).rejects.toThrow("Failed to fetch");
    expect([isOffline(), ask.mock.calls.length, vi.getTimerCount()]).toEqual([false, 1, 0]);
    expect(isByLoss(noAnswer())).toBe(false);
  });

  it("fails once it is known which of both it is; several ask once", async () => {
    const answer = held();
    const ask = vi.fn(() => answer.promise);
    follow(ask);
    const seen: boolean[] = [];
    const failed = [1, 2, 3].map(() => learn(Promise.reject(noAnswer())));
    for (const one of failed) one.catch(() => seen.push(isCut()));
    await later(1000);
    expect([seen, isOffline()]).toEqual([[], false]);
    answer.reject(noAnswer());
    await later(0);
    expect([seen, ask.mock.calls.length]).toEqual([[true, true, true], 1]);
    expect(isByLoss(noAnswer())).toBe(true);
  });

  it("nobody is asked when the server has answered one that was sent later", async () => {
    const ask = there();
    follow(ask);
    const early = held();
    const failed = learn(early.promise).catch(() => {});
    await answers();
    early.reject(noAnswer());
    await failed;
    expect([isOffline(), ask.mock.calls.length]).toEqual([false, 0]);
  });

  it("a question sent before it says nothing: the server is asked again", async () => {
    const first = held();
    const ask = vi.fn(() => first.promise);
    follow(ask);
    const one = fails(noAnswer());
    await later(0);
    const other = held();
    const failed = learn(other.promise).catch(() => {});
    ask.mockImplementation(() => Promise.reject(noAnswer()));
    other.reject(noAnswer());
    first.resolve({});
    await Promise.all([one, failed]);
    expect([isOffline(), ask.mock.calls.length]).toEqual([true, 2]);
  });

  it("a question without an answer says nothing when one that was sent after it has one", async () => {
    const first = held();
    const ask = vi.fn(() => first.promise);
    follow(ask);
    const failed = fails(noAnswer());
    await later(0);
    await answers();
    first.reject(noAnswer());
    await failed;
    expect([isOffline(), ask.mock.calls.length]).toEqual([false, 1]);
  });

  it("another server is down for good: offline only when none of them answers", async () => {
    const [first, second] = [there(), gone()];
    follow(first);
    follow(second);
    await fails(noAnswer());
    expect([isOffline(), first.mock.calls.length, second.mock.calls.length]).toEqual([false, 1, 1]);
    first.mockImplementation(gone());
    await fails(noAnswer());
    expect(isOffline()).toBe(true);
  });

  // WHY: a proxy says 502 to everything while nobody is behind it. Four charts said "could not be
  // loaded", and did so when the server was there again.
  describe.each([502, 503, 504])("a proxy says %i", (status) => {
    const error = Object.assign(new Error("x"), { status });
    const params = { retryAfter: 1 };
    const asksToWait = Object.assign(new Error("x"), {
      status,
      errors: [{ path: "", message: "", params }],
    });

    it("to this one alone: its own error", async () => {
      const ask = there();
      follow(ask);
      await fails(error);
      expect([isOffline(), ask.mock.calls.length, isByLoss(error)]).toEqual([false, 1, false]);
    });

    it.each([
      ["to the question too", error],
      ["and the question has no answer", noAnswer()],
    ])("%s: offline until the server answers", async (_, answer) => {
      const ask = vi.fn(async (): Promise<unknown> => Promise.reject(answer));
      follow(ask);
      await fails(error);
      expect([isOffline(), isCut(), isByLoss(error)]).toEqual([true, true, true]);
      await later(2000);
      expect([isOffline(), ask.mock.calls.length]).toEqual([true, 2]);
      ask.mockImplementation(there());
      await later(5000);
      expect([isOffline(), ask.mock.calls.length]).toEqual([false, 3]);
    });

    it("and when to come again: it knows of a server, so nobody is asked", async () => {
      const ask = gone();
      follow(ask);
      await fails(asksToWait);
      expect([isOffline(), ask.mock.calls.length]).toEqual([false, 0]);
      // It is no sign that the server is there either.
      await fails(noAnswer());
      await fails(asksToWait);
      expect([isOffline(), isByLoss(asksToWait)]).toEqual([true, true]);
    });
  });
});

describe("the user asks at once", () => {
  it("the server is there: back without waiting for the pause", async () => {
    const ask = gone();
    follow(ask);
    await fails(noAnswer());
    ask.mockImplementation(there() as never);
    expect(offlineRetry()).toBe("ready");
    const asked = retryNow();
    expect(offlineRetry()).toBe("asking");
    await asked;
    expect([isOffline(), ask.mock.calls.length]).toEqual([false, 2]);
    await later(600_000);
    expect([ask.mock.calls.length, offlineRetry(), vi.getTimerCount()]).toEqual([2, "ready", 0]);
  });

  it("without an answer it can ask again after 5 seconds, and the page keeps its own pauses", async () => {
    const ask = gone();
    follow(ask);
    await fails(noAnswer());
    ask.mockClear();
    for (let i = 0; i < 100; i++) void retryNow();
    await later(0);
    expect([ask.mock.calls.length, offlineRetry()]).toEqual([1, "unanswered"]);
    // The first pause begins again: 2 seconds.
    await later(1999);
    expect(ask).toHaveBeenCalledTimes(1);
    await later(1);
    expect(ask).toHaveBeenCalledTimes(2);
    await retryNow();
    await later(2999);
    expect([ask.mock.calls.length, offlineRetry()]).toEqual([2, "unanswered"]);
    await later(1);
    expect(offlineRetry()).toBe("ready");
    await retryNow();
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("however often it is pressed, the server is asked no more than each 5 seconds beside the page", async () => {
    const ask = gone();
    follow(ask);
    await fails(noAnswer());
    ask.mockClear();
    for (let i = 0; i < 600; i++) {
      void retryNow();
      await later(100);
    }
    expect(ask.mock.calls.length).toBeLessThanOrEqual(12 + 6);
  });

  it("a question on its way is the one", async () => {
    const answer = held();
    const ask = gone();
    follow(ask);
    await fails(noAnswer());
    ask.mockClear();
    ask.mockImplementation(() => answer.promise as never);
    await later(2000);
    const asked = retryNow();
    answer.resolve({});
    await asked;
    expect([isOffline(), ask.mock.calls.length]).toEqual([false, 1]);
  });

  it("an answer soon after the last loss counts at once for the user, and the next loss waits longer", async () => {
    let isThere = false;
    follow(async () => {
      if (!isThere) throw noAnswer();
    });
    await fails(noAnswer());
    await answers();
    await fails(noAnswer());
    isThere = true;
    await retryNow();
    expect([isOffline(), isCut()]).toEqual([false, false]);
    isThere = false;
    await fails(noAnswer());
    isThere = true;
    await later(9999);
    expect(isCut()).toBe(true);
    await later(1);
    expect(isCut()).toBe(false);
  });

  it("nobody can be asked: everything is loaded again", async () => {
    follow();
    await fails(noAnswer());
    await retryNow();
    expect([isOffline(), offlineRetry()]).toEqual([false, "asking"]);
    await fails(noAnswer());
    expect(isOffline()).toBe(true);
    await retryNow();
    expect(isOffline()).toBe(true);
  });

  it("the browser says that there is no network: the server is asked all the same", async () => {
    const ask = gone();
    follow(ask);
    setBrowserOnline(false);
    await later(0);
    ask.mockImplementation(there() as never);
    await retryNow();
    expect(isOffline()).toBe(false);
  });

  it("data from the device while the server is there are asked for again", async () => {
    follow(there());
    await learn(Promise.resolve(await fromDevice({})));
    const before = renewals();
    await retryNow();
    await retryNow();
    expect(renewals()).toBe(before + 1);
    await later(4999);
    expect(renewals()).toBe(before + 1);
  });

  it("does nothing on a page without a table, nor in a server render", async () => {
    await retryNow();
    expect(offlineRetry()).toBe("ready");
    vi.stubGlobal("window", undefined);
    await retryNow();
    expect(offlineRetry()).toBe("ready");
    vi.unstubAllGlobals();
  });
});

describe("the way back", () => {
  it("the browser says that the network is back", async () => {
    follow();
    await fails(noAnswer());
    setBrowserOnline(true);
    expect([isOffline(), isCut()]).toEqual([false, false]);
  });

  it("the server is asked after 2, 5, 10, 20, 40 and then each 60 seconds, until it answers", async () => {
    const ask = vi.fn(() => Promise.reject(noAnswer()));
    follow(ask);
    await fails(noAnswer());
    ask.mockClear();
    for (const [i, seconds] of [2, 5, 10, 20, 40, 60, 60].entries()) {
      await later(seconds * 1000 - 1);
      expect(ask).toHaveBeenCalledTimes(i);
      await later(1);
      expect(ask).toHaveBeenCalledTimes(i + 1);
    }
    // A refusal is an answer, too.
    ask.mockImplementation(() => Promise.reject(Object.assign(new Error("x"), { status: 401 })));
    await later(60_000);
    expect(isOffline()).toBe(false);
    await later(600_000);
    expect(ask).toHaveBeenCalledTimes(8);
  });

  it("losses that follow each other have longer and longer pauses, until a quiet time; one answer is none", async () => {
    let isThere = false;
    follow(async () => {
      if (!isThere) throw noAnswer();
    });
    for (const seconds of [2, 5, 10, 20, 40, 60, 60]) {
      isThere = false;
      await fails(noAnswer());
      isThere = true;
      await later(seconds * 1000 - 1);
      expect(isOffline()).toBe(true);
      await later(1);
      expect(isOffline()).toBe(false);
      await answers();
    }
    await later(120_000);
    isThere = false;
    await fails(noAnswer());
    isThere = true;
    await later(2000);
    expect(isOffline()).toBe(false);
  });

  it.each([
    ["the server is asked once more before", true],
    ["nobody can be asked", false],
  ])("an answer soon after the last loss waits for the end of the pause: %s", async (_, canAsk) => {
    let isThere = false;
    const ask = vi.fn(async () => {
      if (!isThere) throw noAnswer();
    });
    follow(canAsk ? ask : undefined);
    await fails(noAnswer());
    await answers();
    expect(isOffline()).toBe(false);
    await later(1000);
    await fails(noAnswer());
    isThere = true;
    ask.mockClear();
    for (let i = 0; i < 39; i++) {
      await answers();
      await later(100);
      expect(isCut()).toBe(true);
    }
    // The browser does not know better.
    setBrowserOnline(true);
    expect([isOffline(), isCut(), ask.mock.calls.length]).toEqual([true, true, 0]);
    await later(100);
    expect([isOffline(), isCut()]).toEqual([false, false]);
    expect(ask).toHaveBeenCalledTimes(canAsk ? 1 : 0);
  });

  it("a question that hangs counts as one without an answer", async () => {
    const ask = vi.fn(() => new Promise(() => {}));
    follow(ask);
    const failed = fails(noAnswer());
    await later(4999);
    expect(isOffline()).toBe(false);
    await later(1);
    await failed;
    expect(isOffline()).toBe(true);
    await later(2000 + 10_000 + 5000);
    expect(ask).toHaveBeenCalledTimes(3);
  });

  it("nobody is asked in a hidden tab, and at once when it is seen again", async () => {
    const ask = vi.fn(() => Promise.reject(noAnswer()));
    follow(ask);
    await fails(noAnswer());
    ask.mockClear();
    setHidden(true);
    await later(600_000);
    expect(ask).not.toHaveBeenCalled();
    setHidden(false);
    await later(0);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it("while the browser says that there is no network it is not asked again and again", async () => {
    const ask = vi.fn(() => Promise.reject(noAnswer()));
    follow(ask);
    setBrowserOnline(false);
    // Once: is it so?
    expect([isOffline(), isCut()]).toEqual([true, false]);
    await later(600_000);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(isCut()).toBe(true);
  });

  it("a server that answers all the same is there, such as one on this computer", async () => {
    follow(async () => ({}));
    setBrowserOnline(false);
    expect(isOffline()).toBe(true);
    await later(0);
    expect(isOffline()).toBe(false);
  });
});

it("an answer from the device is none of the server: neither a request nor a question ends it", async () => {
  const stored = await fromDevice({});
  let isBack = false;
  const ask = vi.fn(async () => (isBack ? {} : stored));
  follow(ask);
  await learn(Promise.resolve(stored));
  await later(0);
  expect([isOffline(), isCut()]).toEqual([true, true]);
  await later(2000);
  expect([ask.mock.calls.length, isCut()]).toEqual([2, true]);
  isBack = true;
  await later(5000);
  expect([ask.mock.calls.length, isOffline()]).toEqual([3, false]);
});

it("data from the device are asked for again after growing pauses while the server is there, and not offline", async () => {
  const stored = await fromDevice({});
  const ask = there();
  follow(ask);
  const first = renewals();
  const counts = () => renewals() - first;
  for (const [i, seconds] of [2, 5, 10, 20, 40, 60, 60].entries()) {
    // Many parts are one.
    await learn(Promise.resolve(stored));
    await learn(Promise.resolve(stored));
    await later(seconds * 1000 - 1);
    expect(counts()).toBe(i);
    await later(1);
    expect(counts()).toBe(i + 1);
  }
  await later(600_000);
  expect(counts()).toBe(7);
  await learn(Promise.resolve(stored));
  setHidden(true);
  await later(60_000);
  expect(counts()).toBe(7);
  setHidden(false);
  await later(2000);
  expect(counts()).toBe(8);
  // Offline, it comes with the rest.
  await learn(Promise.resolve(stored));
  ask.mockImplementation(gone());
  await fails(noAnswer());
  await later(600_000);
  expect([counts(), isCut()]).toEqual([8, true]);
});

describe("while the network is there", () => {
  it("no request, no timer and no listener before the start, and none after the end", async () => {
    const add = vi.spyOn(window, "addEventListener");
    const ask = vi.fn(() => Promise.reject(noAnswer()));
    const watch = createNetworkWatch(ask);
    expect(add).not.toHaveBeenCalled();
    const stop = startUnits([watch, createNetworkWatch()]);
    expect(add).toHaveBeenCalledTimes(2);
    await answers();
    expect(vi.getTimerCount()).toBe(0);
    await fails(noAnswer());
    expect(vi.getTimerCount()).toBe(1);
    stop();
    ask.mockClear();
    expect(vi.getTimerCount()).toBe(0);
    await later(100_000);
    expect(ask).not.toHaveBeenCalled();
    window.dispatchEvent(new Event("offline"));
    expect(isOffline()).toBe(false);
  });

  it("nothing in a server render", async () => {
    vi.stubGlobal("window", undefined);
    const stop = createNetworkWatch().start();
    await fails(noAnswer());
    expect([isOffline(), isCut()]).toEqual([false, false]);
    stop();
    vi.unstubAllGlobals();
  });
});
