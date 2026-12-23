import { afterEach, describe, expect, it, vi } from "vitest";
import {
  flushPromises,
  mockFetch,
  mockFinished,
  mockInputRequired,
  startSession,
} from "../__tests__/wf-helpers";
import { createWfErrorFocus } from "./focus";
import { createWfEvents, type WfEventHandlers } from "./events";
import type { UseWfFormReturn } from "./session";

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

function listen(wf: UseWfFormReturn) {
  const heard: unknown[][] = [];
  const events = ["loading", "finished", "error", "form", "token"] as const;
  const on = Object.fromEntries(
    events.map((event) => [event, (...args: unknown[]) => heard.push([event, args[0]])]),
  ) as unknown as WfEventHandlers;
  return { heard, unit: createWfEvents(wf, on) };
}

describe("createWfEvents", () => {
  it("tells of a run, and at the next start what changed while it was stopped", async () => {
    const { LoginForm } = await import("../__tests__/fixtures/login-form.as");
    const done = mockFinished({ data: 1 });
    mockFetch([mockInputRequired(LoginForm, { token: "t1" }), done]);
    const { result: wf } = startSession({ path: "/wf", name: "flow", autoStart: false });
    const { heard, unit } = listen(wf);
    const stop = unit.start();
    expect(heard).toEqual([]);

    const started = wf.start();
    stop();
    await flushPromises();
    expect(heard).toEqual([]);
    unit.start();
    await started;
    await flushPromises();
    expect(heard).toEqual([
      ["form", wf.formDef.value],
      ["token", "t1"],
    ]);

    heard.length = 0;
    await wf.submit({});
    await flushPromises();
    expect(heard).toEqual([
      ["loading", true],
      ["finished", done],
      ["token", undefined],
      ["loading", false],
    ]);
  });

  it("tells of an error once, not that it is gone", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Down")));
    const { result: wf } = startSession({ path: "/wf", name: "flow", autoStart: false });
    const { heard, unit } = listen(wf);
    unit.start();
    await wf.start();
    await flushPromises();
    expect(heard.filter(([event]) => event === "error")).toEqual([["error", { message: "Down" }]]);
  });
});

describe("createWfErrorFocus", () => {
  it("the button of the error screen gets the focus, but not at the automatic start", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Down")));
    const { result: wf } = startSession({ path: "/wf", name: "flow", autoStart: false });
    const screen = document.body.appendChild(document.createElement("div"));
    screen.innerHTML = "<p></p><button></button>";
    const button = screen.querySelector("button")!;
    createWfErrorFocus(wf, () => screen).start();
    await wf.start();
    await flushPromises();
    expect(document.activeElement).toBe(document.body);
    await wf.retry();
    await flushPromises();
    expect(document.activeElement).toBe(button);

    const elsewhere = document.body.appendChild(document.createElement("input"));
    elsewhere.focus();
    await wf.retry();
    await flushPromises();
    expect(document.activeElement).toBe(elsewhere);
  });
});
