import { flushPromises, mount } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import type { WfFinished } from "@atscript/moost-wf";
import AsWfFinish from "../components/defaults/as-wf-finish.vue";

const redirectTo = (target: string): WfFinished => ({
  finished: true,
  next: { trigger: "immediate", action: { type: "redirect", target } },
});

afterEach(() => void vi.restoreAllMocks());

// WHY: Vue Router got the address of a sign-in provider and showed its own "not found".
it("a redirect to another origin is loaded by the browser, one of the app goes to `navigate`", async () => {
  const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {});
  const navigate = vi.fn();
  mount(AsWfFinish, { props: { payload: redirectTo("https://idp.example/authorize"), navigate } });
  await flushPromises();
  expect(assign.mock.calls).toEqual([["https://idp.example/authorize"]]);
  expect(navigate).not.toHaveBeenCalled();

  mount(AsWfFinish, { props: { payload: redirectTo("/home"), navigate } });
  await flushPromises();
  expect(navigate.mock.calls).toEqual([["/home"]]);
  expect(assign).toHaveBeenCalledOnce();
});

it("nothing navigates on a server", async () => {
  const assign = vi.spyOn(window.location, "assign").mockImplementation(() => {});
  const navigate = vi.fn();
  for (const target of ["/home", "https://idp.example/authorize"]) {
    await renderToString(createSSRApp(AsWfFinish, { payload: redirectTo(target), navigate }));
  }
  expect(navigate).not.toHaveBeenCalled();
  expect(assign).not.toHaveBeenCalled();
});
