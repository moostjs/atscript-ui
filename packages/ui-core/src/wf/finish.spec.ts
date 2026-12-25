import type { WfActionRequest, WfFinished } from "@atscript/moost-wf";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, shallowRef } from "vue";
import { getUiTexts } from "@atscript/ui";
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
    t: getUiTexts().t,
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
      t: getUiTexts().t,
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
      t: getUiTexts().t,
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

  it.each(["/home", "home", "home?tab=1", "../orders", "?done", "#end", ""])(
    "%j, a path of the app, goes to `navigate` as the server sent it",
    async (target) => {
      const navigate = vi.fn();
      await redirectTo(target, navigate);
      expect(navigate.mock.calls).toEqual([[target]]);
      expect(assign).not.toHaveBeenCalled();
    },
  );

  // WHY: only the server knows if an address is a page of the app. A server route on the app's own
  // host, such as an identity provider behind the same proxy, went to the router as a path: it had
  // no such page, and the user was stuck in the sign-in.
  it.each([
    "https://app.example/__idp/authorize?client_id=1",
    "https://app.example/home",
    "HTTPS://App.Example",
    "//app.example/home",
    "/\\app.example/home",
    "https:home",
    "http:home",
    "https://idp.example/authorize?client_id=1",
    "//idp.example/authorize",
    "/\\idp.example",
    "/\t/idp.example",
    " https://idp.example",
    "mailto:help@app.example",
    "myapp://signed-in",
    // No address at all, but not a path either.
    "https://idp example",
  ])("%j, with a scheme or a host of its own, is loaded by the browser", async (target) => {
    const navigate = vi.fn();
    await redirectTo(target, navigate);
    expect(navigate).not.toHaveBeenCalled();
    expect(assign.mock.calls).toEqual([[target]]);
  });

  // An app in a shell has a scheme of its own, and a server render has no page at all.
  it.each([
    ["capacitor://localhost/login", { href: "capacitor://localhost/login", assign }],
    ["file:///app/index.html", { href: "file:///app/index.html", assign }],
    ["no page", undefined],
  ])("at %s a path goes to `navigate`, a full address does not", async (_, location) => {
    vi.stubGlobal("location", location);
    const navigate = vi.fn();
    await redirectTo("/home", navigate);
    await redirectTo("https://localhost/authorize", navigate);
    expect(navigate.mock.calls).toEqual([["/home"]]);
    expect(assign.mock.calls).toEqual(location ? [["https://localhost/authorize"]] : []);
    expect(logged).toHaveBeenCalledTimes(location ? 0 : 1);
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
