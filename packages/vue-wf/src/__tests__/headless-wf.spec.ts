// A workflow form built without `<AsWfForm>`'s stock body (since 0.1.208): the composable routes
// declared actions, and the default slot's `form` carries what a custom `<AsForm>` needs.
import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { AsForm, createDefaultTypes } from "@atscript/vue-form";
import AsWfForm from "../components/as-wf-form.vue";
import { mockFetch, mockInputRequired, mountComposable } from "./helpers";

const types = createDefaultTypes();

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useWfForm — supportsAction / dispatchAction (W1)", () => {
  // WHY: the declared-action routing (`withData` → `actionWithData`) lived in `<AsWfForm>` — a
  // custom shell on `useWfForm` sent a `withData` action without its data.
  it("routes a withData action with its data and a plain one without", async () => {
    const { DataActionForm } = await import("./fixtures/action-form.as");
    const { calls } = mockFetch([
      mockInputRequired(DataActionForm, { token: "t1" }),
      mockInputRequired(DataActionForm, { token: "t2" }),
      mockInputRequired(DataActionForm, { token: "t3" }),
    ]);
    const { result } = mountComposable({ path: "/api/wf", name: "auth/draft" });
    await flushPromises();

    expect(result.supportsAction("saveDraft")).toBe(true);
    expect(result.supportsAction("other")).toBe(false);
    await result.dispatchAction("saveDraft", { username: "ann" });
    expect(calls[1]!.body).toHaveProperty("input", {
      action: "saveDraft",
      formData: { username: "ann" },
    });
    await result.dispatchAction("other", { username: "ann" });
    expect((calls[2]!.body as { input: unknown }).input).toEqual({ action: "other" });
  });
});

describe("AsWfForm default slot (W1)", () => {
  // WHY: a custom body had `def` / `formData` / `formContext` only — no server errors and no key
  // to remount on a new schema — so it could not render the step as the stock body does.
  it("a custom body renders the step with `form.errors` / `form.key` and fires actions", async () => {
    const { NormalizedDraftForm } = await import("./fixtures/action-form.as");
    const { calls } = mockFetch([
      mockInputRequired(NormalizedDraftForm, { token: "t1", errors: { username: "Taken" } }),
      mockInputRequired(NormalizedDraftForm, { token: "t2" }),
    ]);
    const keys: number[] = [];
    const Body = defineComponent({
      inheritAttrs: false,
      props: { form: { type: Object, required: true }, actions: { type: Object, required: true } },
      setup(props) {
        return () => {
          const { def, formData, formContext, errors, key } = props.form;
          if (!def || !formData) return h("p", "loading");
          keys.push(key);
          return h(
            AsForm,
            {
              key,
              def,
              formData,
              formContext,
              errors,
              types,
              hideSubmit: true,
              onAction: props.actions.action,
              onUnsupportedAction: props.actions.action,
            },
            {
              "form.footer": ({ action }: { action: (name: string) => void }) =>
                h("button", { type: "button", class: "draft", onClick: () => action("saveDraft") }),
            },
          );
        };
      },
    });
    const wrapper = mount(AsWfForm as any, {
      props: { path: "/api/wf", name: "auth/draft", types },
      slots: { default: (scope: Record<string, unknown>) => h(Body, scope as never) },
    });
    await flushPromises();

    expect(wrapper.text()).toContain("Taken");
    expect(keys.at(-1)).toBeTypeOf("number");
    await wrapper.find("input").setValue(" ann ");
    await wrapper.find("button.draft").trigger("click");
    await flushPromises();
    expect(calls[1]!.body).toHaveProperty("input", {
      action: "saveDraft",
      formData: { username: "ann" },
    });
  });

  // WHY: a custom body's `actions.action(name)` without data sent a withData action with no data.
  it("a custom body's `actions.action(name)` sends the step's data, normalized", async () => {
    const { NormalizedDraftForm } = await import("./fixtures/action-form.as");
    const { calls } = mockFetch([
      mockInputRequired(NormalizedDraftForm, { token: "t1" }),
      mockInputRequired(NormalizedDraftForm, { token: "t2" }),
    ]);
    const Body = defineComponent({
      inheritAttrs: false,
      props: { form: { type: Object, required: true }, actions: { type: Object, required: true } },
      setup(props) {
        return () =>
          h("button", {
            type: "button",
            class: "draft",
            onClick: () => {
              props.form.formData.value.username = " ann ";
              props.actions.action("saveDraft");
            },
          });
      },
    });
    const wrapper = mount(AsWfForm as any, {
      props: { path: "/api/wf", name: "auth/draft", types },
      slots: { default: (scope: Record<string, unknown>) => h(Body, scope as never) },
    });
    await flushPromises();
    await wrapper.find("button.draft").trigger("click");
    await flushPromises();
    expect(calls[1]!.body).toHaveProperty("input", {
      action: "saveDraft",
      formData: { username: "ann" },
    });
  });
});
