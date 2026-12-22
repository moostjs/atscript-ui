import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSSRApp, defineComponent, h, ref } from "vue";
import { flushPromises, mount } from "@vue/test-utils";
import { provideAsLocale } from "@atscript/vue-form";
import { useWfForm } from "../use-wf-form";
import type { UseWfFormReturn } from "../use-wf-form";
import { mockFetch, mockInputRequired, mountComposable } from "./helpers";

// The Vue side of the session (`createWfSession` in `@atscript/ui-core/wf`): when
// it starts and ends, and what it takes from the app around it.

beforeEach(() => {
  vi.restoreAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useWfForm", () => {
  it("starts on mount, not in setup", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { calls } = mockFetch([mockInputRequired(LoginForm, { token: "tok1" })]);
    let inSetup: number | undefined;
    let wf!: UseWfFormReturn;
    mount(
      defineComponent({
        setup() {
          wf = useWfForm({ path: "/api/wf", name: "auth/login" });
          inSetup = calls.length;
          return () => h("div");
        },
      }),
    );
    expect(inSetup).toBe(0);
    await flushPromises();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.body).toEqual({ wfid: "auth/login" });
    expect(wf.formDef.value!.fields).toHaveLength(2);
  });

  it("autoStart: false does not fetch on mount", async () => {
    const { calls } = mockFetch([]);
    mountComposable({ path: "/api/wf", name: "test", autoStart: false });
    await flushPromises();
    expect(calls).toHaveLength(0);
  });

  it("an unmount aborts the request in flight", async () => {
    const signals: AbortSignal[] = [];
    const fetch = vi.fn((_url: string, init: RequestInit) => {
      signals.push(init.signal!);
      return new Promise<Response>(() => {});
    });
    const { result, wrapper } = mountComposable({
      path: "/api/wf",
      name: "test",
      autoStart: false,
      fetch: fetch as unknown as typeof globalThis.fetch,
    });
    void result.start();
    expect(signals[0]!.aborted).toBe(false);
    wrapper.unmount();
    expect(signals[0]!.aborted).toBe(true);
  });

  it("sends the locale `provideAsLocale` gives", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    const { calls } = mockFetch([mockInputRequired(LoginForm), mockInputRequired(LoginForm)]);
    const lang = ref("de");
    let wf!: UseWfFormReturn;
    const Probe = defineComponent({
      setup() {
        wf = useWfForm({ path: "/wf", name: "flow", autoStart: false });
        return () => h("div");
      },
    });
    mount(
      defineComponent({
        setup() {
          provideAsLocale(() => lang.value);
          return () => h(Probe);
        },
      }),
    );
    await wf.start();
    lang.value = "fr";
    await wf.retry();
    expect(
      calls.map((c) => (c.init!.headers as Record<string, string>)["Accept-Language"]),
    ).toEqual(["de", "fr"]);
  });

  it("keys a saved run on the app's `$router` route", async () => {
    const { LoginForm } = await import("./fixtures/login-form.as");
    mockFetch([mockInputRequired(LoginForm, { token: "run-1" })]);
    const route = { matched: [{ path: "/projects/:id/setup" }], params: { id: "1" } };
    mountComposable(
      { path: "/api/wf", name: "users/invite", persistToken: "session" },
      {
        global: {
          config: { globalProperties: { $router: { currentRoute: { value: route } } } },
        },
      },
    );
    await flushPromises();
    const key = "wf:/projects/1/setup:users/invite";
    expect(JSON.parse(sessionStorage.getItem(key)!)).toEqual({ token: "run-1" });
    sessionStorage.removeItem(key);
  });

  it("setup does not read the URL without a window (SSR)", async () => {
    const { renderToString } = await import("vue/server-renderer");
    let result!: UseWfFormReturn;
    const app = createSSRApp(
      defineComponent({
        setup() {
          result = useWfForm({ path: "/api/wf", name: "users/invite", tokenTransport: "query" });
          return () => h("div");
        },
      }),
    );
    vi.stubGlobal("window", undefined);
    try {
      await renderToString(app);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(result.token.value).toBeUndefined();
  });

  // Why: Node 25+ has a process-wide `sessionStorage`, so a server render read
  // (and could leak) one tab's run into every request.
  it("SSR: setup touches neither window nor a defined sessionStorage", async () => {
    const { renderToString } = await import("vue/server-renderer");
    let result!: UseWfFormReturn;
    const app = createSSRApp(
      defineComponent({
        setup() {
          result = useWfForm({
            path: "/api/wf",
            name: "users/invite",
            persistToken: "session",
            tokenTransport: "query",
            initialToken: "link",
          });
          return () => h("div");
        },
      }),
    );
    const storage = { getItem: vi.fn(), setItem: vi.fn(), removeItem: vi.fn() };
    vi.stubGlobal("window", undefined);
    vi.stubGlobal("sessionStorage", storage);
    try {
      await renderToString(app);
    } finally {
      vi.unstubAllGlobals();
    }
    expect(storage.getItem).not.toHaveBeenCalled();
    expect(storage.setItem).not.toHaveBeenCalled();
    expect(result.token.value).toBe("link");
  });
});
