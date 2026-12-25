import { getUiTexts } from "@atscript/ui";
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { ref, shallowRef } from "vue";
import {
  addRequest,
  ANSWER,
  loginRequest,
  pause,
  removePasskeys,
  stubPasskeys,
} from "../__tests__/passkey-browser";
import { createPasskey } from "./passkey";
import type { AsPasskeyRequest } from "./types";

const { t } = getUiTexts();
const EXISTS = "This device already has a passkey for this account.";
const FAILED = "The passkey could not be used. Please try again.";
const UNSUPPORTED = "This browser does not support passkeys.";

let logged: MockInstance<typeof console.error>;
const unhandled = vi.fn();
let stops: (() => void)[] = [];
beforeEach(() => {
  removePasskeys();
  logged = vi.spyOn(console, "error").mockImplementation(() => {});
  process.on("unhandledRejection", unhandled);
});
afterEach(async () => {
  for (const stop of stops) stop();
  stops = [];
  await pause();
  // The module remembers a call that goes on: none may be left for the next spec.
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

/** A field with a passkey; `sent` has what each action carried. */
function field(initial: AsPasskeyRequest | undefined, autofill = false) {
  const request = shallowRef(initial);
  const locked = ref(false);
  const value = ref<string>();
  const fieldError = ref<string>();
  const sent: (string | undefined)[] = [];
  const act = vi.fn(() => void sent.push(value.value));
  const passkey = createPasskey({
    request: () => request.value,
    autofill: () => autofill,
    locked: () => locked.value,
    value: () => value.value,
    setValue: (next) => (value.value = next),
    act,
    fieldError: () => fieldError.value,
    t,
  });
  const start = () => {
    const stop = passkey.start();
    stops.push(stop);
    return stop;
  };
  const shown = () => passkey.shown.value;
  return { request, locked, value, fieldError, sent, act, ask: passkey.ask, start, shown };
}

/** The same, on the page. */
function started(...args: Parameters<typeof field>) {
  const made = field(...args);
  return { ...made, stop: made.start() };
}

describe("a press", () => {
  it("asks at once, in the click itself, then writes the answer and runs the action", async () => {
    const browser = stubPasskeys();
    const { ask, shown, sent } = started(loginRequest());
    expect(browser.calls).toEqual([]);
    const done = ask();
    expect(browser.current()).toMatchObject({ kind: "get", mediation: undefined });
    expect(browser.current().publicKey).toEqual({
      challenge: new ArrayBuffer(3),
      rpId: "shop.example",
      allowCredentials: [],
      userVerification: "required",
    });
    expect(shown()).toEqual({ available: true, busy: true, error: undefined });
    await browser.current().answer();
    await done;
    expect(sent).toEqual([ANSWER]);
    expect(shown().busy).toBe(false);
  });

  it("adds one with `create`", async () => {
    const browser = stubPasskeys();
    const { ask, sent } = started(addRequest());
    void ask();
    expect(browser.current().kind).toBe("create");
    await browser.current().answer();
    expect(sent).toEqual([ANSWER]);
  });

  it("a second one while busy asks nothing", async () => {
    const browser = stubPasskeys();
    const { ask } = started(loginRequest());
    void ask();
    await ask();
    expect(browser.calls).toHaveLength(1);
  });

  it.each(["NotAllowedError", "AbortError"])("%s: cancelled, no error, again", async (name) => {
    const browser = stubPasskeys();
    const { ask, shown, sent } = started(addRequest());
    void ask();
    await browser.current().fail(name);
    expect(shown()).toEqual({ available: true, busy: false, error: undefined });
    void ask();
    await browser.current().answer();
    expect(sent).toEqual([ANSWER]);
    expect(logged).not.toHaveBeenCalled();
  });

  it("no credential at all: as cancelled", async () => {
    const browser = stubPasskeys();
    const { ask, shown, sent } = started(loginRequest());
    void ask();
    await browser.current().answer(null);
    expect([shown().busy, shown().error, sent]).toEqual([false, undefined, []]);
  });

  it("InvalidStateError to `add`: the device has one; the next press takes the text away", async () => {
    const browser = stubPasskeys();
    const { ask, shown } = started(addRequest());
    void ask();
    await browser.current().fail("InvalidStateError");
    expect(shown()).toEqual({ available: true, busy: false, error: EXISTS });
    expect(logged).not.toHaveBeenCalled();
    void ask();
    expect(shown().error).toBeUndefined();
  });

  it("any other error: a text, and the error on the console, without what was asked", async () => {
    const browser = stubPasskeys();
    const { ask, shown, sent } = started(loginRequest("U0VDUkVU"));
    void ask();
    await browser.current().fail("SecurityError");
    expect(shown()).toEqual({ available: true, busy: false, error: FAILED });
    expect(logged).toHaveBeenCalledTimes(1);
    const [, error] = logged.mock.calls[0]!;
    expect((error as DOMException).name).toBe("SecurityError");
    expect(JSON.stringify(logged.mock.calls)).not.toMatch(/U0VDUkVU|shop/);
    expect(sent).toEqual([]);
  });

  it("options or an answer that cannot be read", async () => {
    const browser = stubPasskeys();
    const broken = started(loginRequest("a*b"));
    await broken.ask();
    expect(broken.shown()).toEqual({ available: true, busy: false, error: FAILED });
    const { ask, shown } = started(loginRequest());
    void ask();
    await browser.current().answer({ id: "AQID" });
    expect(shown()).toEqual({ available: true, busy: false, error: FAILED });
  });

  it("an action that throws leaves the button free, and the page hears of it", async () => {
    const browser = stubPasskeys();
    const report = vi.fn();
    vi.stubGlobal("reportError", report);
    const { ask, act, shown } = started(loginRequest());
    const failure = new Error("of the app");
    act.mockImplementation(() => {
      throw failure;
    });
    const done = ask();
    await browser.current().answer();
    await done;
    expect(shown()).toEqual({ available: true, busy: false, error: undefined });
    expect(report).toHaveBeenCalledWith(failure);
  });

  it.each(["before", "while"])("a field locked %s it: nothing is asked or sent", async (when) => {
    const browser = stubPasskeys();
    const { ask, locked, shown, sent } = started(loginRequest());
    if (when === "before") locked.value = true;
    void ask();
    locked.value = true;
    await pause();
    expect(browser.open()).toEqual([]);
    expect(browser.calls).toHaveLength(when === "before" ? 0 : 1);
    expect([shown().busy, shown().error, sent]).toEqual([false, undefined, []]);
  });

  it("gone meanwhile: the call ends, nothing is written", async () => {
    const browser = stubPasskeys();
    const { ask, stop, shown, sent } = started(loginRequest());
    const done = ask();
    stop();
    expect(shown().busy).toBe(false);
    await done;
    expect(browser.open()).toEqual([]);
    await ask();
    expect([browser.calls.length, sent, logged.mock.calls]).toEqual([1, [], []]);
  });

  it("an answer that comes although the call was aborted counts for nothing", async () => {
    const browser = stubPasskeys({ knowsSignal: false });
    const { ask, stop, sent } = started(loginRequest());
    void ask();
    stop();
    await browser.current().answer();
    expect(sent).toEqual([]);
  });
});

describe("a browser without passkeys", () => {
  it("says so in place of the button, but not where it is one way of several", async () => {
    const { shown, ask } = started(addRequest());
    expect(shown()).toEqual({ available: false, busy: false, error: UNSUPPORTED });
    await ask();
    expect(shown().busy).toBe(false);
    expect(started(loginRequest(), true).shown()).toMatchObject({
      available: false,
      error: undefined,
    });
  });

  it("is known once it is on the page: before, the button is there, as in the server's HTML", () => {
    const { shown, start } = field(addRequest());
    expect(shown()).toEqual({ available: true, busy: false, error: undefined });
    start();
    expect(shown().available).toBe(false);
  });

  it("a page that is not secure", () => {
    stubPasskeys();
    vi.stubGlobal("isSecureContext", false);
    expect(started(addRequest()).shown().available).toBe(false);
  });

  it("no request: nothing", () => {
    expect(started(undefined).shown()).toEqual({
      available: false,
      busy: false,
      error: undefined,
    });
  });
});

describe("the autofill", () => {
  it("waits for a pick, then does what a press does", async () => {
    const browser = stubPasskeys();
    const { shown, sent } = started(loginRequest(), true);
    await pause();
    expect(browser.current()).toMatchObject({ kind: "get", mediation: "conditional" });
    expect(shown().busy).toBe(false);
    await browser.current().answer();
    expect(sent).toEqual([ANSWER]);
    // The challenge has its answer: nothing waits any more.
    expect(browser.calls).toHaveLength(1);
  });

  it("no call where the browser has none, nor to add a passkey, nor without the flag", async () => {
    const browser = stubPasskeys();
    started(addRequest(), true);
    started(loginRequest(), false);
    await pause();
    const old = stubPasskeys({ autofill: false });
    started(loginRequest(), true);
    await pause();
    vi.stubGlobal("PublicKeyCredential", class {});
    started(loginRequest(), true);
    await pause();
    expect([...browser.calls, ...old.calls]).toEqual([]);
  });

  it("a press ends it, asks once it has ended, and it goes on after a cancel", async () => {
    const browser = stubPasskeys();
    const { ask, shown, sent } = started(loginRequest(), true);
    await pause();
    const [waiting] = browser.calls;
    void ask();
    expect(shown().busy).toBe(true);
    expect([waiting!.signal.aborted, browser.calls.length]).toEqual([true, 1]);
    await pause(20);
    expect(browser.current().mediation).toBeUndefined();
    await browser.current().fail("NotAllowedError");
    expect(shown().busy).toBe(false);
    expect(browser.current().mediation).toBe("conditional");
    await browser.current().answer();
    expect(sent).toEqual([ANSWER]);
  });

  it("does not go on after a press that got its answer", async () => {
    const browser = stubPasskeys();
    const { ask, sent } = started(loginRequest(), true);
    await pause();
    void ask();
    await pause(20);
    await browser.current().answer();
    await pause();
    expect(sent).toEqual([ANSWER]);
    expect(browser.calls.map((call) => call.mediation)).toEqual(["conditional", undefined]);
  });

  it("a call that does not know `signal` holds up a press for a second at most", async () => {
    const browser = stubPasskeys({ knowsSignal: false });
    const { ask, shown, sent } = started(loginRequest(), true);
    await pause();
    const [deaf] = browser.calls;
    void ask();
    await pause(500);
    expect(browser.calls).toHaveLength(1);
    deaf!.isOpen = false;
    await pause(700);
    expect(browser.calls).toHaveLength(2);
    await browser.calls[1]!.answer();
    expect([sent, shown().busy]).toEqual([[ANSWER], false]);
  });

  it("ends with the component, and while the field is locked", async () => {
    const browser = stubPasskeys();
    const { locked, stop, start } = started(loginRequest(), true);
    await pause();
    locked.value = true;
    await pause(20);
    expect(browser.open()).toEqual([]);
    locked.value = false;
    await pause(20);
    expect(browser.current().mediation).toBe("conditional");
    stop();
    await pause(20);
    expect(browser.open()).toEqual([]);
    // Shown again, and as React does it in development: out and in at once.
    start()();
    start();
    await pause(20);
    expect(browser.open()).toHaveLength(1);
  });

  it("refused at once: it is not asked for again and again, and says nothing on the page", async () => {
    const browser = stubPasskeys();
    const { shown } = started(loginRequest(), true);
    await pause();
    await browser.current().fail("NotAllowedError");
    await pause(20);
    expect(browser.calls).toHaveLength(1);
    const other = started(loginRequest(), true);
    await pause();
    await browser.current().fail("SecurityError");
    await pause(20);
    expect(browser.calls).toHaveLength(2);
    expect([shown().error, other.shown().error]).toEqual([undefined, undefined]);
    expect(logged).toHaveBeenCalledTimes(1);
  });

  it("a pick that the user cancels: it waits again", async () => {
    const browser = stubPasskeys();
    started(loginRequest(), true);
    await pause();
    const now = Date.now();
    vi.spyOn(Date, "now").mockReturnValue(now + 5000);
    await browser.current().fail("NotAllowedError");
    expect(browser.calls).toHaveLength(2);
    expect(browser.current().mediation).toBe("conditional");
  });

  it("two forms on a page take turns; a press in one of them comes before both", async () => {
    const browser = stubPasskeys();
    const first = started(loginRequest("AAAA"), true);
    const second = started(loginRequest("AQID"), true);
    const byte = () => new Uint8Array(browser.current().publicKey.challenge as ArrayBuffer)[0];
    await pause();
    expect(byte()).toBe(0);
    void second.ask();
    await pause(20);
    expect([byte(), browser.current().mediation]).toEqual([1, undefined]);
    await browser.current().fail("NotAllowedError");
    expect([byte(), browser.current().mediation]).toEqual([0, "conditional"]);
    first.stop();
    await pause(20);
    expect([byte(), browser.current().mediation]).toEqual([1, "conditional"]);
    expect(logged).not.toHaveBeenCalled();
  });

  it("a press in another form ends the one that goes on", async () => {
    const browser = stubPasskeys();
    const first = started(loginRequest());
    const second = started(addRequest());
    void first.ask();
    void second.ask();
    await pause(20);
    expect([first.shown().busy, second.shown().busy]).toEqual([false, true]);
    expect(browser.current().kind).toBe("create");
  });
});

describe("a new challenge", () => {
  it("empties the field, and the autofill starts over with it", async () => {
    const browser = stubPasskeys();
    const { request, value } = started(loginRequest("AAAA"), true);
    await pause();
    await browser.current().answer();
    expect(value.value).toBe(ANSWER);
    request.value = loginRequest("AQID");
    await pause();
    expect(value.value).toBeUndefined();
    expect(browser.current().publicKey.challenge).toEqual(new Uint8Array([1, 2, 3]).buffer);
  });

  it("while the autofill waits: the old call ends first", async () => {
    const browser = stubPasskeys();
    const { request } = started(loginRequest("AAAA"), true);
    await pause();
    request.value = loginRequest("AQID");
    await pause(20);
    expect(browser.calls).toHaveLength(2);
    expect(browser.calls[0]!.signal.aborted).toBe(true);
    expect(browser.current().publicKey.challenge).toEqual(new Uint8Array([1, 2, 3]).buffer);
  });

  it("the same one in another object changes nothing", async () => {
    const browser = stubPasskeys();
    const { request, value } = started(loginRequest(), true);
    value.value = "as it was";
    await pause();
    request.value = loginRequest();
    await pause(20);
    expect([browser.calls.length, value.value]).toEqual([1, "as it was"]);
  });

  it("takes our error away, and ends a press", async () => {
    const browser = stubPasskeys();
    const { request, ask, shown, sent } = started(addRequest("AAAA"));
    void ask();
    await browser.current().fail("SecurityError");
    expect(shown().error).toBe(FAILED);
    request.value = addRequest("AQID");
    await pause();
    expect(shown().error).toBeUndefined();
    void ask();
    request.value = addRequest("AgID");
    await pause();
    expect([shown().busy, browser.open(), sent]).toEqual([false, [], []]);
  });

  it("after three answers of the autofill that were refused it is over; the button goes on", async () => {
    const browser = stubPasskeys();
    const { request, ask, sent, shown, stop, start } = started(loginRequest("AAAA"), true);
    for (const challenge of ["AAAB", "AAAC", "AAAD"]) {
      await pause(20);
      expect(browser.current().mediation).toBe("conditional");
      await browser.current().answer();
      request.value = loginRequest(challenge);
    }
    await pause(20);
    expect([browser.calls.length, sent.length]).toEqual([3, 3]);
    expect(shown()).toEqual({ available: true, busy: false, error: undefined });
    void ask();
    await browser.current().answer();
    expect(sent).toHaveLength(4);
    // Neither with the next challenge nor when the same form is shown again.
    request.value = loginRequest("AAAE");
    await pause(20);
    stop();
    start();
    await pause(20);
    expect(browser.calls.map((call) => call.mediation)).toEqual([
      "conditional",
      "conditional",
      "conditional",
      undefined,
    ]);
  });

  it("without an answer of the autofill before it does not count towards the three", async () => {
    const browser = stubPasskeys();
    const { request, ask } = started(loginRequest("AAAA"), true);
    for (const challenge of ["AAAB", "AAAC", "AAAD", "AAAE"]) {
      await pause(20);
      request.value = loginRequest(challenge);
    }
    for (const challenge of ["AAAF", "AAAG", "AAAH", "AAAI"]) {
      await pause(20);
      void ask();
      await pause(20);
      expect(browser.current().mediation).toBeUndefined();
      await browser.current().answer();
      request.value = loginRequest(challenge);
    }
    await pause(20);
    expect(browser.current().mediation).toBe("conditional");
  });

  it("the server's error at the field stays, until the next press", async () => {
    stubPasskeys();
    const { request, fieldError, value, ask, shown } = started(loginRequest("AAAA"));
    value.value = ANSWER;
    fieldError.value = "Refused by the server";
    request.value = loginRequest("AQID");
    await pause();
    expect(shown().error).toBe("Refused by the server");
    void ask();
    expect(shown().error).toBeUndefined();
  });
});
