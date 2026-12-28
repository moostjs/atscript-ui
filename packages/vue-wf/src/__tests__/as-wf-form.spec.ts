import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import AsWfForm from "../components/as-wf-form.vue";
import { createDefaultTypes } from "@atscript/vue-form";
import { AS_UI_MESSAGES } from "@atscript/ui/messages";
import {
  mockFetch,
  mockInputRequired,
  mockFinished,
  restoreLocation,
  stubLocationSearch,
} from "./helpers";

const types = createDefaultTypes();

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function mountAsWfForm(propsOverrides?: Record<string, unknown>) {
  return mount(AsWfForm as any, {
    props: { path: "/api/wf", name: "auth/login", types, ...propsOverrides },
  });
}

describe("AsWfForm", () => {
  it("renders AsForm when inputRequired received", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm)]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    expect(wrapper.find("form").exists()).toBe(true);
    expect(wrapper.findAll("input").length).toBeGreaterThanOrEqual(2);
  });

  it("passes errors to AsForm", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm, { errors: { username: "Required" } })]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    expect(wrapper.text()).toContain("Required");
  });

  it("emits finished when workflow completes", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm), mockFinished({ userId: 42 })]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    const emitted = wrapper.emitted("finished");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({ finished: true, userId: 42 });
  });

  it("a run that waits elsewhere ends the form; the screen says how it goes on, or the outlet's own text", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const shown = async (answer: Record<string, unknown>) => {
      mockFetch([mockInputRequired(LoginForm), answer]);
      const wrapper = mountAsWfForm();
      await flushPromises();
      await wrapper.find("form").trigger("submit");
      await flushPromises();
      expect(wrapper.emitted("finished")).toEqual([[answer]]);
      expect(wrapper.emitted("error")).toBeUndefined();
      expect(wrapper.find("form").exists()).toBe(false);
      return wrapper.find(".as-wf-finish").text();
    };
    expect(await shown({ sent: true })).toBe(AS_UI_MESSAGES.UI_WF_SENT);
    expect(await shown({ sent: true, message: "Look into your inbox" })).toBe(
      "Look into your inbox",
    );
    expect(await shown({ waiting: true })).toBe(AS_UI_MESSAGES.UI_WF_WAITING);
    expect(await shown({ outlet: "awaiting-payment" })).toBe(AS_UI_MESSAGES.UI_WF_WAITING);
    expect(await shown({ outlet: "awaiting-payment", message: "Pay the invoice" })).toBe(
      "Pay the invoice",
    );
  });

  it("emits error on server error", async () => {
    mockFetch([{ error: { message: "Not found", status: 404 } }]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    const emitted = wrapper.emitted("error");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toMatchObject({ message: "Not found" });
  });

  it.each([
    ["no answer", () => Promise.reject(new TypeError("Load failed"))],
    ["a proxy with nobody behind it", async () => new Response("<h1>Bad</h1>", { status: 502 })],
  ])(
    "the first request got %s: it says so, and Retry starts the workflow once",
    async (_, first) => {
      const { LoginForm } = await import("./fixtures/login-form.as");
      const { fetchMock, calls } = mockFetch([mockInputRequired(LoginForm)]);
      fetchMock.mockImplementationOnce(first);
      const wrapper = mountAsWfForm();
      await flushPromises();
      expect(wrapper.find("[role=alert]").text()).toBe(AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT);
      const buttons = wrapper.findAll("button");
      expect(buttons.map((button) => button.text())).toEqual([AS_UI_MESSAGES.UI_RETRY]);
      await buttons[0]!.trigger("click");
      await flushPromises();
      expect(calls.map(({ body }) => body)).toEqual([{ wfid: "auth/login" }]);
      expect(wrapper.find("[role=alert]").exists()).toBe(false);
      expect(wrapper.findAll("input").length).toBeGreaterThanOrEqual(2);
    },
  );

  it("without an answer it says that there is no connection, and keeps what was typed", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { fetchMock } = mockFetch([mockInputRequired(LoginForm)]);
    const wrapper = mountAsWfForm();
    await flushPromises();
    await wrapper.find("input").setValue("ann");
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.text()).toContain(AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT);
    expect(wrapper.text()).not.toContain("Failed to fetch");
    expect(wrapper.find("input").element.value).toBe("ann");
  });

  it("a `fetch` of the app that gives up after a time is told, and the form can be sent again", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { fetchMock } = mockFetch([mockInputRequired(LoginForm), mockFinished()]);
    const wrapper = mountAsWfForm();
    await flushPromises();
    await wrapper.find("input").setValue("ann");
    fetchMock.mockRejectedValueOnce(new DOMException("aborted", "AbortError"));
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.text()).toContain(AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT);
    expect(wrapper.emitted("error")).toEqual([[{ message: AS_UI_MESSAGES.UI_OFFLINE_NOT_SENT }]]);
    expect(wrapper.emitted("loading")!.at(-1)).toEqual([false]);
    expect(wrapper.find("input").element.value).toBe("ann");
    await wrapper.find("form").trigger("submit");
    await flushPromises();
    expect(wrapper.emitted("finished")).toHaveLength(1);
  });

  it("emits the error code and body of a refused request", async () => {
    const body = { statusCode: 409, message: "Limit reached", code: "limit" };
    vi.stubGlobal(
      "fetch",
      vi.fn(
        async () => ({ ok: false, status: 409, json: async () => body }) as unknown as Response,
      ),
    );

    const wrapper = mountAsWfForm();
    await flushPromises();

    expect(wrapper.emitted("error")?.[0]?.[0]).toEqual({
      message: "Limit reached",
      status: 409,
      code: "limit",
      body,
    });
  });

  it("emits form event when form schema received", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm, { context: { hint: "test" } })]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    const emitted = wrapper.emitted("form");
    expect(emitted).toBeTruthy();
    expect(emitted![0]![0]).toHaveProperty("fields");
    expect(emitted![0]![1]).toEqual({ hint: "test" });
  });

  it("emits loading events", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm)]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    const emitted = wrapper.emitted("loading");
    expect(emitted).toBeTruthy();
    const values = emitted!.map((e) => e[0]);
    expect(values).toContain(true);
    expect(values).toContain(false);
  });

  it("renders default error slot for errors without form", async () => {
    mockFetch([{ error: { message: "Workflow broken" } }]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    expect(wrapper.text()).toContain("Workflow broken");
  });

  it("renders finished slot content", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm), mockFinished()]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    expect(wrapper.find("form").exists()).toBe(false);
  });

  it("submit button disables during loading (default slot)", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    let resolveSecond!: (v: unknown) => void;
    let callCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        callCount++;
        if (callCount === 1) {
          return { ok: true, json: async () => mockInputRequired(LoginForm) };
        }
        return new Promise((resolve) => {
          resolveSecond = resolve;
        });
      }),
    );

    const wrapper = mountAsWfForm();
    await flushPromises();

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    const button = wrapper.find("form > button:last-of-type");
    expect(button.exists()).toBe(true);
    expect(button.attributes("disabled")).toBeDefined();

    resolveSecond({ ok: true, json: async () => mockFinished() });
    await flushPromises();
  });

  it("classifies @ui.form.action as stateless (no data sent)", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");

    const { calls } = mockFetch([
      mockInputRequired(ActionForm, { token: "tok1" }),
      mockInputRequired(ActionForm, { token: "tok2" }),
    ]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    const actionButtons = wrapper.findAll("button[type='button']");
    const resendBtn = actionButtons.find((b) => b.text().includes("Resend"));
    expect(resendBtn).toBeDefined();
    await resendBtn!.trigger("click");
    await flushPromises();

    expect(calls[1]!.body).toHaveProperty("input.action", "resend");
    expect((calls[1]!.body as { input: Record<string, unknown> }).input).not.toHaveProperty(
      "formData",
    );
  });

  it("paints the AsForm loading overlay while a server round-trip is in flight", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    let resolveSecond!: (v: unknown) => void;
    let callCount = 0;

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        callCount++;
        if (callCount === 1) {
          return { ok: true, json: async () => mockInputRequired(LoginForm) };
        }
        return new Promise((resolve) => {
          resolveSecond = resolve;
        });
      }),
    );

    const wrapper = mountAsWfForm();
    await flushPromises();

    // First request settled — form rendered, no overlay.
    expect(wrapper.find("form").exists()).toBe(true);
    expect(wrapper.find(".as-form-overlay").exists()).toBe(false);

    // Submit kicks off the second (pending) request.
    await wrapper.find("form").trigger("submit");
    await flushPromises();

    // Overlay is up while loading and the form is `inert`.
    expect(wrapper.find(".as-form-overlay").exists()).toBe(true);
    expect(wrapper.find("form").attributes("inert")).toBeDefined();

    // Resolve the in-flight request (workflow finishes).
    resolveSecond({ ok: true, json: async () => mockFinished() });
    await flushPromises();

    // Form is gone (replaced by finished slot), so the overlay must also be gone.
    expect(wrapper.find(".as-form-overlay").exists()).toBe(false);
  });

  it("clears the loading overlay after a server response that keeps the form mounted", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([
      mockInputRequired(LoginForm),
      mockInputRequired(LoginForm, { errors: { username: "Required" } }),
    ]);

    const wrapper = mountAsWfForm();
    await flushPromises();
    expect(wrapper.find(".as-form-overlay").exists()).toBe(false);

    await wrapper.find("form").trigger("submit");
    await flushPromises();

    // Second response landed — same form, new errors. Overlay must be down.
    expect(wrapper.find("form").exists()).toBe(true);
    expect(wrapper.find(".as-form-overlay").exists()).toBe(false);
    expect(wrapper.find("form").attributes("inert")).toBeUndefined();
  });

  it("classifies @wf.action.withData as data action", async () => {
    const { DataActionForm } = await import("./fixtures/action-form.as");

    const { calls } = mockFetch([
      mockInputRequired(DataActionForm, { token: "tok1" }),
      mockInputRequired(DataActionForm, { token: "tok2" }),
    ]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    const actionButtons = wrapper.findAll("button[type='button']");
    const saveBtn = actionButtons.find((b) => b.text().includes("Save Draft"));
    expect(saveBtn).toBeDefined();
    await saveBtn!.trigger("click");
    await flushPromises();

    expect(calls[1]!.body).toHaveProperty("input.action", "saveDraft");
    expect(calls[1]!.body).toHaveProperty("input.formData");
  });

  it("exposes action() that fires a stateless action without formData", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");

    const { calls } = mockFetch([
      mockInputRequired(ActionForm, { token: "tok1" }),
      mockInputRequired(ActionForm, { token: "tok2" }),
    ]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    // Host-fired via the defineExpose surface (no data passed).
    (wrapper.vm as any).action("resend");
    await flushPromises();

    expect(calls[1]!.body).toHaveProperty("input.action", "resend");
    expect((calls[1]!.body as { input: Record<string, unknown> }).input).not.toHaveProperty(
      "formData",
    );
  });

  it("exposes action() that routes a withData action through actionWithData", async () => {
    const { DataActionForm } = await import("./fixtures/action-form.as");

    const { calls } = mockFetch([
      mockInputRequired(DataActionForm, { token: "tok1" }),
      mockInputRequired(DataActionForm, { token: "tok2" }),
    ]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    // Host passes data — classifier must send it as formData.
    (wrapper.vm as any).action("saveDraft", { draft: 1 });
    await flushPromises();

    expect(calls[1]!.body).toHaveProperty("input.action", "saveDraft");
    expect(calls[1]!.body).toHaveProperty("input.formData");
  });

  // Why: a with-data action shipped the raw form data while a submit ships the
  // normalized data (`@normalize.*`), so the step got "  ann " from "Save draft"
  // and "ann" from "Submit".
  it("a withData action ships the normalized form data, like a submit", async () => {
    const { NormalizedDraftForm } = await import("./fixtures/action-form.as");
    const { calls } = mockFetch([
      mockInputRequired(NormalizedDraftForm, { token: "tok1" }),
      mockInputRequired(NormalizedDraftForm, { token: "tok2" }),
    ]);
    const wrapper = mountAsWfForm();
    await flushPromises();
    await wrapper.find("input").setValue("  ann ");

    const saveBtn = wrapper.findAll("button[type='button']").find((b) => b.text().includes("Save"));
    await saveBtn!.trigger("click");
    await flushPromises();

    expect(calls[1]!.body).toHaveProperty("input.action", "saveDraft");
    expect(calls[1]!.body).toHaveProperty("input.formData", { username: "ann" });
  });

  // Why: the docs promise that a host-fired `action(name)` of a withData action
  // ships the current form payload; it shipped none.
  it("a host-fired withData action without data ships the form's current (normalized) data", async () => {
    const { NormalizedDraftForm } = await import("./fixtures/action-form.as");
    const { calls } = mockFetch([
      mockInputRequired(NormalizedDraftForm, { token: "tok1" }),
      mockInputRequired(NormalizedDraftForm, { token: "tok2" }),
    ]);
    const wrapper = mountAsWfForm();
    await flushPromises();
    await wrapper.find("input").setValue(" bob");

    (wrapper.vm as any).action("saveDraft");
    await flushPromises();

    expect(calls[1]!.body).toHaveProperty("input.action", "saveDraft");
    expect(calls[1]!.body).toHaveProperty("input.formData", { username: "bob" });
  });

  it("exposes supportsAction reflecting declared action ids", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    mockFetch([mockInputRequired(ActionForm)]);

    const wrapper = mountAsWfForm();
    await flushPromises();

    // Gating signal is the declared action id, not the field name.
    expect((wrapper.vm as any).supportsAction("resend")).toBe(true);
    expect((wrapper.vm as any).supportsAction("nope")).toBe(false);
  });

  // Why: an app that put the link's token in its URL had no way to follow a
  // token the server rotated, so a reload resent the stale one.
  it("emits token when the next token changes — not for initialToken, not when unchanged", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    mockFetch([
      mockInputRequired(ActionForm, { token: "link" }),
      mockInputRequired(ActionForm, { token: "link", errors: { username: "Taken" } }),
      mockInputRequired(ActionForm, { token: "rotated" }),
      mockFinished(),
    ]);

    const wrapper = mountAsWfForm({ name: "users/invite", initialToken: "link" });
    await flushPromises();
    expect(wrapper.emitted("token")).toBeUndefined();

    (wrapper.vm as any).action("resend");
    await flushPromises();
    expect(wrapper.emitted("token")).toBeUndefined();

    (wrapper.vm as any).action("resend");
    await flushPromises();
    expect(wrapper.emitted("token")).toEqual([["rotated"]]);

    (wrapper.vm as any).action("resend");
    await flushPromises();
    expect(wrapper.emitted("finished")).toBeTruthy();
    expect(wrapper.emitted("token")).toEqual([["rotated"], [undefined]]);
  });

  it("never emits token with cookie transport", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    mockFetch([mockInputRequired(ActionForm, { token: "tok1" }), mockFinished()]);

    const wrapper = mountAsWfForm({ tokenTransport: "cookie" });
    await flushPromises();
    (wrapper.vm as any).action("resend");
    await flushPromises();

    expect(wrapper.emitted("finished")).toBeTruthy();
    expect(wrapper.emitted("token")).toBeUndefined();
  });

  it("emits the token an in-band outlet pause hands over", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    mockFetch([
      mockInputRequired(ActionForm, { token: "tok1" }),
      { outlet: "awaiting-payment", wfs: "pay" },
    ]);

    const wrapper = mountAsWfForm();
    await flushPromises();
    (wrapper.vm as any).action("resend");
    await flushPromises();

    expect(wrapper.emitted("finished")).toBeTruthy();
    expect(wrapper.emitted("token")).toEqual([["tok1"], ["pay"]]);
  });

  it("emits the fresh token a refused answer carries", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    const answers = [
      { ok: true, status: 200, body: mockInputRequired(ActionForm, { token: "link" }) },
      { ok: false, status: 400, body: { message: "Try again", wfs: "fresh" } },
    ];
    let i = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        const { ok, status, body } = answers[i++]!;
        return { ok, status, json: async () => body } as unknown as Response;
      }),
    );

    const wrapper = mountAsWfForm({ initialToken: "link" });
    await flushPromises();
    (wrapper.vm as any).action("resend");
    await flushPromises();

    expect(wrapper.emitted("error")).toBeTruthy();
    expect(wrapper.emitted("token")).toEqual([["fresh"]]);
  });

  it("query transport: does not echo the URL's token on mount", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    stubLocationSearch("?wfs=from-url");
    const { calls } = mockFetch([mockInputRequired(ActionForm, { token: "from-url" })]);

    try {
      const wrapper = mountAsWfForm({ tokenTransport: "query" });
      await flushPromises();
      expect(calls[0]!.body).toEqual({ wfid: "auth/login", wfs: "from-url" });
      expect(wrapper.emitted("token")).toBeUndefined();
    } finally {
      restoreLocation();
    }
  });

  it("@link-used fires without persist-token too", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    mockFetch([mockInputRequired(ActionForm, { token: "link" })]);
    const onLinkUsed = vi.fn();

    mountAsWfForm({ initialToken: "link", onLinkUsed });
    await flushPromises();

    expect(onLinkUsed).toHaveBeenCalledTimes(1);
  });

  it("persist-token: a reload resumes the saved run and fires @link-used once", async () => {
    const { ActionForm } = await import("./fixtures/action-form.as");
    history.replaceState(null, "", "/invite");
    sessionStorage.setItem(
      "wf:/invite:users/invite",
      JSON.stringify({ link: "link", token: "rotated" }),
    );
    const { calls } = mockFetch([
      mockInputRequired(ActionForm, { token: "rotated" }),
      mockInputRequired(ActionForm, { token: "rotated-2" }),
    ]);
    const onLinkUsed = vi.fn();

    try {
      const wrapper = mountAsWfForm({
        name: "users/invite",
        initialToken: "link",
        persistToken: "session",
        onLinkUsed,
      });
      await flushPromises();
      expect(calls[0]!.body).toEqual({ wfid: "users/invite", wfs: "rotated" });
      expect(onLinkUsed).toHaveBeenCalledTimes(1);
      expect(wrapper.emitted("token")).toBeUndefined();

      (wrapper.vm as any).action("resend");
      await flushPromises();
      expect(wrapper.emitted("token")).toEqual([["rotated-2"]]);
      expect(JSON.parse(sessionStorage.getItem("wf:/invite:users/invite")!)).toEqual({
        link: "link",
        token: "rotated-2",
      });
      expect(onLinkUsed).toHaveBeenCalledTimes(1);
    } finally {
      sessionStorage.clear();
    }
  });
});

// WHY: a value of the address bar in `input` answered the step that waits, unseen by the user.
it.each([
  ["a link", { initialToken: "link" }, "link"],
  ["a saved run", { persistToken: "session" }, "saved"],
])("%s: the first request resumes the run without `input`", async (_, props, token) => {
  const { LoginForm } = await import("./fixtures/login-form.as");
  sessionStorage.setItem("run", JSON.stringify({ token: "saved" }));
  const { calls } = mockFetch([mockInputRequired(LoginForm, { token })]);
  mountAsWfForm({ ...props, persistTokenKey: "run", input: { authz: "x" } });
  await flushPromises();
  sessionStorage.clear();
  expect(calls.map(({ body }) => body)).toEqual([{ wfid: "auth/login", wfs: token }]);
});

// WHY: the form of the step before stayed, and its Submit sent the old answers to the next one.
it("the next step failed: the message and Retry take the place of the form", async () => {
  const { LoginForm } = await import("./fixtures/login-form.as");
  const { ActionForm } = await import("./fixtures/action-form.as");
  const { calls } = mockFetch([
    mockInputRequired(LoginForm, { token: "t" }),
    { error: "Down", resendInput: false, wfs: "t" },
    mockInputRequired(ActionForm, { token: "t" }),
  ]);
  const wrapper = mount(AsWfForm as any, {
    props: { path: "/api/wf", name: "auth/login", types },
    attachTo: document.body,
  });
  await flushPromises();
  for (const box of wrapper.findAll("input")) await box.setValue("typed-text");
  wrapper.find("input").element.focus();
  await wrapper.find("form").trigger("submit");
  await flushPromises();
  expect(wrapper.find("form").exists()).toBe(false);
  expect(wrapper.find('[role="alert"]').text()).toBe("Down");
  expect(wrapper.findAll("button").map((button) => button.text())).toEqual(["Retry"]);
  expect(document.activeElement).toBe(wrapper.find("button").element);

  await wrapper.find("button").trigger("click");
  await flushPromises();
  expect(calls[2]!.body).toEqual({ wfs: "t" });
  expect(wrapper.find('[role="alert"]').exists()).toBe(false);
  expect(document.activeElement).toBe(wrapper.find("form input").element);
  wrapper.unmount();
});

// WHY: with the token of a run anybody goes on with it; scripts and recordings read attributes.
it("neither a token nor a typed password is in the page", async () => {
  const { LoginForm } = await import("./fixtures/login-form.as");
  mockFetch([mockInputRequired(LoginForm, { token: "run-token" })]);
  const wrapper = mountAsWfForm({
    initialToken: "link-token",
    fetchOptions: { headers: { authorization: "access-token" } },
  });
  await flushPromises();
  for (const box of wrapper.findAll("input")) await box.setValue("hunter2-typed");
  expect(wrapper.findAll("input").length).toBeGreaterThanOrEqual(2);
  expect(wrapper.html()).not.toMatch(/-token|hunter2/);
});
