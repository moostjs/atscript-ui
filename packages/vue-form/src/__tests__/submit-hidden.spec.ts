import { installDynamicResolver } from "@atscript/ui-fns";
import { mount } from "@vue/test-utils";
import { beforeAll, describe, expect, it } from "vitest";
import { h, nextTick } from "vue";
import AsForm from "../components/as-form.vue";
import type { AsFormExposed } from "../components/types";
import { ComputedSubmitForm, NoSubmitForm } from "./fixtures/submit-hidden.as";
import { mountForm } from "./helpers";

beforeAll(() => installDynamicResolver());

/** As a browser submits a form with one text input, button or not. */
const enter = (form: Element) =>
  form.dispatchEvent(new SubmitEvent("submit", { cancelable: true, submitter: null }));

describe("a form whose model hides the submit button", () => {
  it("has none, no slot in its place, and Enter does not submit it", () => {
    const { wrapper } = mountForm(NoSubmitForm);
    expect(wrapper.find("button").exists()).toBe(false);
    // Not sent by the browser either.
    expect(enter(wrapper.element)).toBe(false);
    expect(wrapper.emitted("submit")).toBeUndefined();
    const slot = mount(AsForm as never, {
      props: wrapper.props() as never,
      slots: { "form.submit": () => h("button", "Own") } as never,
    });
    expect(slot.find("button").exists()).toBe(false);
  });

  it("`submit()` from code submits it", () => {
    const { wrapper } = mountForm(NoSubmitForm);
    expect((wrapper.vm as unknown as AsFormExposed).submit()).toMatchObject({ ok: true });
    expect(wrapper.emitted("submit")).toHaveLength(1);
  });

  it("follows a function of the data", async () => {
    const { wrapper, formData } = mountForm(ComputedSubmitForm);
    expect(wrapper.find(".as-submit-btn").exists()).toBe(true);
    formData.value.name = "hide";
    await nextTick();
    expect(wrapper.find(".as-submit-btn").exists()).toBe(false);
  });

  it("the app's `hide-submit` hides it in any case, and Enter submits as before", async () => {
    const { wrapper } = mountForm(ComputedSubmitForm);
    await wrapper.setProps({ hideSubmit: true } as never);
    expect(wrapper.find(".as-submit-btn").exists()).toBe(false);
    enter(wrapper.element);
    expect(wrapper.emitted("submit")).toHaveLength(1);
  });
});
