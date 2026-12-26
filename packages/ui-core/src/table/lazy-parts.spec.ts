import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createLazyParts } from "./lazy-parts";

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["performance"] });
});
afterEach(() => {
  vi.useRealTimers();
});

const settle = () => new Promise((resolve) => setImmediate(resolve));

it("loads once for all who ask", async () => {
  const load = vi.fn(async () => "parts");
  const { parts, ask } = createLazyParts(load);
  expect(load).not.toHaveBeenCalled();
  const failed = vi.fn();
  ask(failed);
  ask(failed);
  expect(parts.value).toBeUndefined();
  await settle();
  ask(failed);
  expect(parts.value).toBe("parts");
  expect(load).toHaveBeenCalledOnce();
  expect(failed).not.toHaveBeenCalled();
});

it("tells of a failure once, and tries again after half a minute", async () => {
  const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("offline"));
  load.mockResolvedValue("parts");
  const { parts, ask } = createLazyParts(load);
  const failed = vi.fn();
  ask(failed);
  await settle();
  ask(failed);
  expect(failed).toHaveBeenCalledExactlyOnceWith(new Error("offline"));
  expect(load).toHaveBeenCalledOnce();
  vi.advanceTimersByTime(30_000);
  ask(failed);
  await settle();
  expect(parts.value).toBe("parts");
});
