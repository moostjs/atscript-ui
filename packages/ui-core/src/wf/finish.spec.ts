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
