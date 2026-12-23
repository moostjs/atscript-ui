import type { WfActionRequest, WfFinished } from "@atscript/moost-wf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { createWfFinish } from "./finish";

// Through `<AsWfFinish>`: `as-wf-finish.spec.ts` in `@atscript/vue-wf`.

const dismiss: WfActionRequest = { type: "dismiss" };
const auto: WfFinished = {
  finished: true,
  next: { trigger: "auto", timeoutMs: 1000, action: dismiss },
};
const immediate: WfFinished = { finished: true, next: { trigger: "immediate", action: dismiss } };

function finishOf(initial: WfFinished) {
  const payload = shallowRef<WfFinished | null>(initial);
  const onDismiss = vi.fn();
  const onAction = vi.fn();
  const finish = createWfFinish({
    payload: () => payload.value,
    navigate: () => undefined,
    onAction,
    onDismiss,
  });
  return { payload, onDismiss, onAction, finish };
}

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe("createWfFinish", () => {
  it("runs nothing until started; a stop clears the countdown, a start begins it again", () => {
    const { onDismiss, finish } = finishOf(auto);
    vi.advanceTimersByTime(2000);
    expect(finish.totalSeconds.value).toBe(0);

    finish.start()();
    expect(vi.getTimerCount()).toBe(0);

    finish.start();
    vi.advanceTimersByTime(999);
    expect(onDismiss).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("a cancelled countdown stays cancelled at the next start", () => {
    const { finish } = finishOf(auto);
    const stop = finish.start();
    finish.cancelAuto();
    stop();
    finish.start();
    expect(finish.autoCancelled.value).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });

  // Why: React stops and starts a mounted unit (StrictMode, `<Activity>`).
  it("an `immediate` action runs once across starts", () => {
    const { onDismiss, onAction, finish } = finishOf(immediate);
    finish.start()();
    finish.start();
    expect(onAction).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it.each<[string, (finish: ReturnType<typeof createWfFinish>) => void]>([
    ["ran out", () => vi.advanceTimersByTime(1000)],
    ["was skipped", (finish) => finish.skipAuto()],
  ])("an `auto` action whose countdown %s does not run again", (_, run) => {
    const { onAction, finish } = finishOf(auto);
    const stop = finish.start();
    run(finish);
    stop();
    finish.start();
    vi.advanceTimersByTime(2000);
    expect(onAction).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each<[string, WfFinished]>([
    ["auto", { ...auto }],
    ["immediate", immediate],
  ])("after a cancelled countdown, an `%s` payload that arrives while stopped runs", (_, next) => {
    const { payload, onAction, finish } = finishOf(auto);
    const stop = finish.start();
    finish.cancelAuto();
    stop();
    payload.value = next;
    finish.start();
    vi.advanceTimersByTime(1000);
    expect(onAction).toHaveBeenCalledOnce();
  });

  it("`defer` says when an `immediate` action runs, once", () => {
    const onDismiss = vi.fn();
    const due: (() => void)[] = [];
    const finish = createWfFinish({
      payload: () => immediate,
      navigate: () => undefined,
      onAction: vi.fn(),
      onDismiss,
      defer: (run) => due.push(run),
    });
    finish.start()();
    finish.start();
    expect(onDismiss).not.toHaveBeenCalled();
    expect(due).toHaveLength(1);
    due[0]!();
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("a new payload runs its own mode while started only", async () => {
    const { payload, onDismiss, finish } = finishOf(auto);
    const stop = finish.start();
    payload.value = immediate;
    await nextTick();
    expect(onDismiss).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);

    stop();
    payload.value = auto;
    await nextTick();
    expect(vi.getTimerCount()).toBe(0);
  });
});

// WHY: a router cannot leave its app. React Router threw on the address of a sign-in provider and
// Vue Router showed its own "not found", with a run that was over.
describe("where a redirect goes", () => {
  const assign = vi.fn();
  const logged = vi.fn();

  function redirectTo(target: string, navigate?: (url: string) => void | Promise<void>) {
    const finish = createWfFinish({
      payload: () => ({
        finished: true,
        next: { trigger: "immediate", action: { type: "redirect", target } },
      }),
      navigate: () => navigate,
      onAction: vi.fn(),
      onDismiss: vi.fn(),
    });
    finish.start();
    return vi.advanceTimersByTimeAsync(0);
  }

  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(logged);
    vi.stubGlobal("location", { href: "https://app.example/shop/cart?step=2", assign });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    assign.mockReset();
    logged.mockReset();
  });

  it.each(["/home", "home?tab=1", "../orders", "?done", "#end", ""])(
    "%j, a path of the app, goes to `navigate` as the server sent it",
    async (target) => {
      const navigate = vi.fn();
      await redirectTo(target, navigate);
      expect(navigate.mock.calls).toEqual([[target]]);
      expect(assign).not.toHaveBeenCalled();
    },
  );

  // WHY: a router read the full address as a path of the app and found no page.
  it.each([
    ["https://app.example/home?tab=1#top", "/home?tab=1#top"],
    ["https://app.example:443/home", "/home"],
    ["HTTPS://App.Example", "/"],
    ["//app.example/home", "/home"],
    ["/\\app.example/home", "/home"],
  ])("%j, a full address of this origin, goes to `navigate` as %j", async (target, path) => {
    const navigate = vi.fn();
    await redirectTo(target, navigate);
    expect(navigate.mock.calls).toEqual([[path]]);
    expect(assign).not.toHaveBeenCalled();
  });

  it("a full address is right for a `navigate` that looks at the origin itself", async () => {
    const target = "https://app.example/home?tab=1";
    const push = vi.fn();
    await redirectTo(target, (url) => {
      const { origin, pathname, search } = new URL(url, location.href);
      if (origin === new URL(location.href).origin) push(pathname + search);
      else location.assign(url);
    });
    await redirectTo(target, (url) => {
      if (url.startsWith("http")) location.assign(url);
      else push(url);
    });
    expect(push.mock.calls).toEqual([["/home?tab=1"], ["/home?tab=1"]]);
    expect(assign).not.toHaveBeenCalled();
  });

  it("a `navigate` that needs a full address throws for a path, and the browser loads it", async () => {
    const push = vi.fn();
    await redirectTo("https://app.example/home?tab=1", (url) => push(new URL(url).pathname));
    expect(push).not.toHaveBeenCalled();
    expect(assign.mock.calls).toEqual([["https://app.example/home?tab=1"]]);
  });

  it.each([
    "https://idp.example/authorize?client_id=1",
    // Its path alone would be the address of another host.
    "https://app.example//idp.example",
    "http://app.example/home",
    "https://app.example:8443/home",
    "//idp.example/authorize",
    "/\\idp.example",
    "HTTPS://IDP.example",
    "myapp://signed-in",
  ])("%j, elsewhere, is loaded by the browser", async (target) => {
    const navigate = vi.fn();
    await redirectTo(target, navigate);
    expect(navigate).not.toHaveBeenCalled();
    expect(assign.mock.calls).toEqual([[target]]);
  });

  // An app in a shell has a scheme of its own, which has no origin.
  it("a path in an app that is no web page goes to `navigate`", async () => {
    vi.stubGlobal("location", { href: "capacitor://localhost/login", assign });
    const navigate = vi.fn();
    await redirectTo("/home", navigate);
    expect(navigate).toHaveBeenCalledWith("/home");
    expect(assign).not.toHaveBeenCalled();
  });

  it.each(["javascript:alert(1)", " java\nscript:alert(1)"])("%j goes nowhere", async (target) => {
    for (const navigate of [undefined, vi.fn()]) {
      await redirectTo(target, navigate);
      if (navigate) expect(navigate).not.toHaveBeenCalled();
    }
    expect(assign).not.toHaveBeenCalled();
    expect(logged).toHaveBeenCalledTimes(2);
  });

  // WHY: the run is over and its form is gone, so the page stayed empty for good.
  it.each<[string, () => void | Promise<void>]>([
    [
      "throws",
      () => {
        throw new Error("no such route");
      },
    ],
    ["rejects", () => Promise.reject(new Error("a chunk is missing"))],
  ])(
    "the browser loads the target when `navigate` %s, and the console says why",
    async (_, fails) => {
      await redirectTo("/home", fails);
      expect(assign.mock.calls).toEqual([["/home"]]);
      expect(logged).toHaveBeenCalledOnce();
    },
  );
});
