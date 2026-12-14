import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { createDefaultTypes } from "@atscript/vue-form";
import AsWfForm from "../components/as-wf-form.vue";
import { mockFinished, mockInputRequired } from "./helpers";

// A round-trip makes the step's form `inert`, which drops focus to `<body>`.
// When the answer lands and nothing else holds focus: the same step gives it
// back to the element that had it, a new step to its first field control (an
// invalid one first), a manual finish screen to its primary button. Focus on
// `<body>` as the round-trip starts (a mouse click in Safari does not focus the
// button) counts as on the element of the step focused last.
// happy-dom applies no inert focus fixup, so each test drops focus itself with
// `blur()`.

const types = createDefaultTypes();
const mounted: VueWrapper[] = [];

beforeEach(() => {
  vi.restoreAllMocks();
});
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

/** `fetch` answering the start at once and each later request when the test calls `answer`. */
function stubFetch(start: Record<string, unknown>) {
  let answer: ((data: Record<string, unknown>) => void) | undefined;
  let calls = 0;
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => {
      const data =
        calls++ === 0
          ? start
          : await new Promise<Record<string, unknown>>((resolve) => (answer = resolve));
      return { ok: true, json: async () => data } as Response;
    }),
  );
  return { answer: (data: Record<string, unknown>) => answer?.(data) };
}

/** Mount into `attachTo` (default: a fresh element in the document). */
async function mountWf(attachTo: Element = document.body) {
  const wrapper = mount(AsWfForm as any, {
    props: { path: "/api/wf", name: "auth/login", types },
    attachTo,
  });
  mounted.push(wrapper);
  await flushPromises();
  return {
    wrapper,
    input: (name: string) => wrapper.find<HTMLInputElement>(`input[name="${name}"]`).element,
    /** Submit from the focused element; the form turns `inert` and focus drops. */
    submit: async () => {
      await wrapper.find("form").trigger("submit");
      await flushPromises();
      expect(wrapper.find("form").attributes("inert")).toBeDefined();
      (document.activeElement as HTMLElement | null)?.blur();
      expect(document.activeElement).toBe(document.body);
    },
  };
}

describe("AsWfForm keeps keyboard focus across a round-trip", () => {
  it("the same step paused again with a server error: focus is back on the input submitted from", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { answer } = stubFetch(mockInputRequired(LoginForm));
    const { input, submit } = await mountWf();
    const password = input("password");
    password.focus();

    await submit();
    answer(mockInputRequired(LoginForm, { errors: { password: "Wrong password" } }));
    await flushPromises();

    expect(input("password")).toBe(password);
    expect(document.activeElement).toBe(password);
  });

  it("Safari click order (the password input focused, then focus on `<body>` as the round-trip starts): focus is back on the password input", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { answer } = stubFetch(mockInputRequired(LoginForm));
    const { input, submit } = await mountWf();
    const password = input("password");
    password.focus();
    password.blur(); // a mouse click on Submit in Safari: the button does not take focus

    await submit();
    answer(mockInputRequired(LoginForm, { errors: { password: "Wrong password" } }));
    await flushPromises();

    expect(input("password")).toBe(password);
    expect(document.activeElement).toBe(password);
  });

  it("a new step: focus lands on its first field control", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { MfaForm } = await import("./fixtures/mfa-form.as");
    const { answer } = stubFetch(mockInputRequired(LoginForm));
    const { input, submit } = await mountWf();
    input("password").focus();

    await submit();
    answer(mockInputRequired(MfaForm));
    await flushPromises();

    expect(document.activeElement).toBe(input("code"));
  });

  it("a new step with a field error: focus lands on the invalid field control first", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { MfaForm } = await import("./fixtures/mfa-form.as");
    const { answer } = stubFetch(mockInputRequired(MfaForm));
    const { input, submit } = await mountWf();
    input("code").focus();

    await submit();
    answer(mockInputRequired(LoginForm, { errors: { password: "Expired, enter it again" } }));
    await flushPromises();

    expect(input("username")).toBeDefined();
    expect(document.activeElement).toBe(input("password"));
  });

  it("a new step inside a focus trap that caught the drop (a modal dialog): focus still lands on its first field control", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { MfaForm } = await import("./fixtures/mfa-form.as");
    const trap = document.createElement("div");
    trap.tabIndex = -1;
    document.body.appendChild(trap);
    const { answer } = stubFetch(mockInputRequired(LoginForm));
    const { input, submit } = await mountWf(trap);
    input("password").focus();

    await submit();
    trap.focus(); // the trap takes the focus the inert form dropped
    answer(mockInputRequired(MfaForm));
    await flushPromises();

    expect(document.activeElement).toBe(input("code"));
  });

  it("focus moved outside the workflow while it is busy stays there", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { MfaForm } = await import("./fixtures/mfa-form.as");
    const { answer } = stubFetch(mockInputRequired(LoginForm));
    const { input, submit } = await mountWf();
    input("username").focus();
    await submit();
    const outside = document.createElement("input");
    document.body.appendChild(outside);
    outside.focus();

    answer(mockInputRequired(MfaForm));
    await flushPromises();

    expect(document.activeElement).toBe(outside);
  });

  it("the first step after the auto-start does not take focus", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    stubFetch(mockInputRequired(LoginForm));
    const { input } = await mountWf();

    expect(input("username")).toBeDefined();
    expect(document.activeElement).toBe(document.body);
  });

  it("a manual finish: its primary button has focus", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { answer } = stubFetch(mockInputRequired(LoginForm));
    const { wrapper, input, submit } = await mountWf();
    input("password").focus();

    await submit();
    answer(
      mockFinished({
        next: {
          trigger: "manual",
          primary: { label: "Continue", action: { type: "dismiss" } },
          options: [{ label: "Sign out", action: { type: "reload" } }],
        },
      }),
    );
    await flushPromises();

    expect(document.activeElement).toBe(wrapper.find(".as-wf-finish-primary").element);
  });
});
