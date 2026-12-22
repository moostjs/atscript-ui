import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { h } from "vue";
import { createDefaultTypes } from "@atscript/vue-form";
import AsWfForm from "../components/as-wf-form.vue";
import { mockInputRequired } from "./helpers";

// Why: after a 410 the old step stayed on screen with working buttons.

const types = createDefaultTypes();
const mounted: VueWrapper[] = [];
const GONE = { message: "Gone", code: "WF_EXPIRED" };

afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
  document.body.innerHTML = "";
  vi.unstubAllGlobals();
});

/** `"step"`: the login form under a token of its own; `"gone"`: a 410; `"down"`: a 503. */
async function mountWf(
  answers: ("step" | "gone" | "down")[],
  slots?: Record<string, unknown>,
  props = {},
) {
  const { LoginForm } = await import("./fixtures/login-form.as");
  const bodies: Record<string, unknown>[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(init.body as string));
      const answer = answers[bodies.length - 1];
      const step = answer === "step";
      const body = step
        ? mockInputRequired(LoginForm, { token: `t${bodies.length}` })
        : answer === "gone"
          ? GONE
          : { message: "Down" };
      const status = step ? 200 : answer === "gone" ? 410 : 503;
      return { ok: step, status, json: async () => body } as Response;
    }),
  );
  const wrapper = mount(AsWfForm as any, {
    props: { path: "/api/wf", name: "auth/login", types, input: { plan: "a" }, ...props },
    attachTo: document.body,
    ...(slots ? { slots: slots as never } : {}),
  });
  mounted.push(wrapper);
  await flushPromises();
  return {
    wrapper,
    bodies,
    submit: async () => {
      await wrapper.find("form").trigger("submit");
      await flushPromises();
    },
  };
}

describe("AsWfForm — an expired run", () => {
  it("shows the message and a button instead of the form; the button gives a fresh form", async () => {
    const { wrapper, bodies, submit } = await mountWf(["step", "gone", "step"]);
    await submit();

    expect(wrapper.find("form").exists()).toBe(false);
    expect(wrapper.find('[role="alert"]').text()).toBe("Gone");
    expect(wrapper.emitted("error")).toHaveLength(1);
    expect(wrapper.emitted("error")![0]![0]).toMatchObject({ status: 410, code: "WF_EXPIRED" });
    expect(wrapper.emitted("token")).toEqual([["t1"], [undefined]]);
    expect(wrapper.emitted("finished")).toBeUndefined();
    expect((wrapper.vm as unknown as { expired: boolean }).expired).toBe(true);

    const button = wrapper.find("button");
    expect(button.text()).toBe("Start over");
    await button.trigger("click");
    await flushPromises();
    expect(bodies[2]).toEqual({ wfid: "auth/login", input: { formData: { plan: "a" } } });
    expect(wrapper.find("form").exists()).toBe(true);
    expect(wrapper.find('[role="alert"]').exists()).toBe(false);
    expect((wrapper.vm as unknown as { expired: boolean }).expired).toBe(false);
  });

  it("the exposed `restart` starts over", async () => {
    const { wrapper, bodies, submit } = await mountWf(["step", "gone", "step"]);
    await submit();
    await (wrapper.vm as unknown as { restart: () => Promise<void> }).restart();
    expect(bodies).toHaveLength(3);
    expect(wrapper.find("form").exists()).toBe(true);
  });

  it("focus goes to the button, then to the fresh form's first field", async () => {
    const { wrapper, submit } = await mountWf(["step", "gone", "gone", "step"]);
    wrapper.find("input").element.focus();
    await submit();
    expect(document.activeElement).toBe(wrapper.find("button").element);
    // Again dead: the button of the new screen.
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(wrapper.find("button").element);
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(document.activeElement).toBe(wrapper.find("input").element);
  });

  it("does not take focus on the automatic start, nor from an element elsewhere", async () => {
    await mountWf(["gone"]);
    expect(document.activeElement).toBe(document.body);

    const { submit } = await mountWf(["step", "gone"]);
    const outside = document.body.appendChild(document.createElement("input"));
    outside.focus();
    await submit();
    expect(document.activeElement).toBe(outside);
  });

  it("a `wf.error` slot gets `expired` and `restart`, and its `retry` starts over", async () => {
    const { wrapper, bodies, submit } = await mountWf(["step", "gone", "step"], {
      "wf.error": (scope: any) =>
        h("button", { onClick: scope.retry }, `${scope.expired} ${scope.error.message}`),
    });
    await submit();
    expect(wrapper.text()).toBe("true Gone");
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(bodies[2]).toMatchObject({ wfid: "auth/login" });
    expect(wrapper.find("form").exists()).toBe(true);
  });

  it("an error before any form has a Retry button, with the same focus rule", async () => {
    const { wrapper, bodies, submit } = await mountWf(["down", "step", "gone", "down", "step"]);
    expect(wrapper.find('[role="alert"]').text()).toBe("Down");
    expect(wrapper.find("button").text()).toBe("Retry");
    expect(document.activeElement).toBe(document.body);
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(wrapper.find("form").exists()).toBe(true);

    // A failed restart.
    await submit();
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(wrapper.find("button").text()).toBe("Retry");
    expect(document.activeElement).toBe(wrapper.find("button").element);
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(bodies).toHaveLength(5);
    expect(document.activeElement).toBe(wrapper.find("input").element);
  });

  it("a page that restarts in `@error` ends in the expired state when all is refused", async () => {
    const answers = ["step", ...Array.from({ length: 9 }, () => "gone")] as ("step" | "gone")[];
    let form: { restart: () => Promise<void> } | undefined;
    const { wrapper, bodies, submit } = await mountWf(answers, undefined, {
      initialToken: "link",
      onError: (e: { status?: number }) => {
        if (e.status === 410) void form!.restart();
      },
    });
    form = wrapper.vm as unknown as typeof form;
    await submit();
    await flushPromises();
    await flushPromises();
    expect(bodies.slice(2).map((body) => body.wfs)).toEqual(["link", undefined]);
    expect(wrapper.find("button").text()).toBe("Start over");
  });

  it("a custom default slot gets `state.expired` and `actions.restart`", async () => {
    const { wrapper, bodies } = await mountWf(["gone", "step"], {
      default: ({ form, state, actions }: any) =>
        state.expired
          ? h("button", { onClick: actions.restart }, "Again")
          : form.def
            ? h("i")
            : null,
    });
    expect(wrapper.html()).toContain("Again");
    await wrapper.find("button").trigger("click");
    await flushPromises();
    expect(bodies[1]).toEqual({ wfid: "auth/login", input: { formData: { plan: "a" } } });
    expect(wrapper.find("i").exists()).toBe(true);
  });
});
