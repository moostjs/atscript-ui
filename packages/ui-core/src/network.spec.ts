import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { noAnswer, setBrowserOnline } from "./__tests__/dom-helpers";
import { createNetworkWatch, isCut, isOffline, isWithoutAnswer, learn } from "./network";
import { startUnits } from "./units";

const device = vi.hoisted(() => ({ answers: new WeakSet<object>() }));
vi.mock("./device-data", () => ({
  deviceTimeOf: (answer: object) => (device.answers.has(answer) ? 1 : undefined),
}));

let stops: (() => void)[] = [];
/** Follows the network until the end of the test. */
function follow(ask?: () => Promise<unknown>): () => void {
  const stop = createNetworkWatch(ask).start();
  stops.push(stop);
  return stop;
}
const fails = (error: unknown) => learn(Promise.reject(error)).catch(() => {});
const answers = () => learn(Promise.resolve({}));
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
      "a module in Chrome",
      new TypeError("Failed to fetch dynamically imported module: http://x/a.js"),
      false,
    ],
    ["a mistake of the app", new TypeError("x is not a function"), false],
    ["cancelled", Object.assign(noAnswer(), { aborted: true }), false],
    ["cancelled by its signal", new DOMException("no", "AbortError"), false],
    ["500", Object.assign(new Error("x"), { status: 500 }), false],
    ["429", Object.assign(new Error("x"), { status: 429 }), false],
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
    await fails(noAnswer());
    await fails(Object.assign(new Error("x"), { status: 403 }));
    expect(isOffline()).toBe(false);
  });

  it("the success of a query of the app says nothing: its rows may come from anywhere", async () => {
    follow();
    await fails(noAnswer());
    await learn(Promise.resolve({}), true);
    expect(isOffline()).toBe(true);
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

  it("a request that fails right after the answer does not start with short pauses again", async () => {
    const ask = vi.fn(async (): Promise<unknown> => ({}));
    follow(ask);
    for (const seconds of [2, 5, 10]) {
      await fails(noAnswer());
      await later(seconds * 1000 - 1);
      expect(isOffline()).toBe(true);
      await later(1);
      expect(isOffline()).toBe(false);
    }
    await answers();
    await fails(noAnswer());
    await later(2000);
    expect(isOffline()).toBe(false);
  });

  it("a question that hangs counts as one without an answer", async () => {
    const ask = vi.fn(() => new Promise(() => {}));
    follow(ask);
    await fails(noAnswer());
    await later(2000 + 10_000 + 5000);
    expect(ask).toHaveBeenCalledTimes(2);
  });

  it("nobody is asked in a hidden tab, and at once when it is seen again", async () => {
    const ask = vi.fn(() => Promise.reject(noAnswer()));
    follow(ask);
    await fails(noAnswer());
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
  const stored = {};
  device.answers.add(stored);
  let isBack = false;
  const ask = vi.fn(async () => (isBack ? {} : stored));
  follow(ask);
  await learn(Promise.resolve(stored));
  expect([isOffline(), isCut()]).toEqual([true, true]);
  await later(2000);
  expect([ask.mock.calls.length, isCut()]).toEqual([1, true]);
  isBack = true;
  await later(5000);
  expect([ask.mock.calls.length, isOffline()]).toEqual([2, false]);
});

describe("while the network is there", () => {
  it("no request, no timer and no listener before the start, and none after the end", async () => {
    const add = vi.spyOn(window, "addEventListener");
    const ask = vi.fn(async () => ({}));
    const watch = createNetworkWatch(ask);
    expect(add).not.toHaveBeenCalled();
    const stop = startUnits([watch, createNetworkWatch()]);
    expect(add).toHaveBeenCalledTimes(2);
    await answers();
    expect(vi.getTimerCount()).toBe(0);
    await fails(noAnswer());
    expect(vi.getTimerCount()).toBe(1);
    stop();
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
