import { createFormDef } from "@atscript/ui";
import { AsForm, createDefaultTypes, type TAsComponentProps } from "@atscript/vue-form";
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createSSRApp,
  h,
  KeepAlive,
  nextTick,
  reactive,
  shallowReactive,
  type Component,
  type FunctionalComponent,
} from "vue";
import { renderToString } from "vue/server-renderer";
import {
  addRequest,
  ANSWER,
  loginRequest,
  pause,
  removePasskeys,
  stubPasskeys,
} from "../../../ui-core/src/__tests__/passkey-browser";
import AsPasskey from "../components/as-passkey.vue";
import type { AsPasskeyRequest } from "../types";
import { PasskeyForm } from "./fixtures/passkey-form.as";

interface Given {
  request?: AsPasskeyRequest;
  autofill?: boolean;
  disabled?: boolean;
  readonly?: boolean;
  errors?: Record<string, string>;
  isGone?: boolean;
}

beforeEach(removePasskeys);
let unmount: (() => void) | undefined;
afterEach(async () => {
  unmount?.();
  unmount = undefined;
  await pause(20);
  vi.restoreAllMocks();
});

/** A page with a form whose passkey field gets what is in `given`. */
function pageOf(initial: Given) {
  const given = shallowReactive<Given>(initial);
  const formData = reactive({ value: {} as { passkey?: string } });
  const sent: unknown[] = [];
  const Passkey: FunctionalComponent<
    TAsComponentProps<string>,
    { action: (id: string) => void }
  > = (props, { emit }) => {
    const { errors: _, isGone: __, ...own } = given;
    return h(AsPasskey, { ...props, ...own, onAction: (id: string) => emit("action", id) });
  };
  Passkey.inheritAttrs = false;
  Passkey.emits = ["action"];
  const page = {
    render: () =>
      h(KeepAlive, () =>
        given.isGone
          ? undefined
          : h(AsForm as Component, {
              def,
              formData,
              types,
              components,
              errors: given.errors,
              onAction: (...args: unknown[]) => sent.push(args),
            }),
      ),
  };
  const def = createFormDef(PasskeyForm);
  const types = createDefaultTypes();
  const components = { passkey: Passkey };
  return { page, given, formData, sent };
}

async function mounted(initial: Given) {
  const made = pageOf(initial);
  const wrapper = mount(made.page, { attachTo: document.body });
  unmount = () => wrapper.unmount();
  await pause();
  const button = () => wrapper.find<HTMLButtonElement>(".as-passkey-btn");
  return { ...made, wrapper, button };
}

describe("AsPasskey", () => {
  it("one press asks, writes the answer, then runs the field's action with it", async () => {
    const browser = stubPasskeys();
    const { wrapper, button, sent } = await mounted({ request: loginRequest() });
    expect(button().text()).toBe("Use a passkey");
    expect(button().attributes()).toMatchObject({ type: "button", "aria-busy": "false" });
    expect(wrapper.find(".as-passkey-icon").attributes("aria-hidden")).toBe("true");
    expect(wrapper.find(".as-field-action-link").exists()).toBe(false);
    await button().trigger("click");
    expect(button().attributes()).toMatchObject({ "aria-busy": "true", "aria-disabled": "true" });
    // It keeps the focus.
    expect(button().element.disabled).toBe(false);
    await browser.current().answer();
    expect(sent).toEqual([["passkey", { passkey: ANSWER }]]);
    expect(button().attributes("aria-busy")).toBe("false");
    // Nothing of it in the page.
    expect(wrapper.html()).not.toMatch(/AQID|AAAA|shop/);
  });

  it("our error is tied to the button and announced, next to the server's own", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const browser = stubPasskeys();
    const { wrapper, button, given } = await mounted({
      request: addRequest(),
      errors: { passkey: "Refused", __form: "Of the form" },
    });
    const alerts = () => wrapper.findAll("[role=alert]").map((el) => el.text());
    expect(alerts()[0]).toBe("Refused");
    await button().trigger("click");
    await browser.current().fail("InvalidStateError");
    const text = "This device already has a passkey for this account.";
    expect(alerts().join()).toContain(text);
    expect(alerts().join()).toContain("Refused");
    expect(alerts().join()).toContain("Of the form");
    const described = button()
      .attributes("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)?.textContent?.trim());
    expect(described).toEqual([text, "Refused"]);
    // A new challenge: ours goes, theirs stays.
    given.request = addRequest("AQID");
    await pause();
    expect(alerts().join()).not.toContain(text);
    expect(alerts().join()).toContain("Of the form");
  });

  it("a refused answer: the server's error at the field is there with the new challenge", async () => {
    const browser = stubPasskeys();
    const { wrapper, button, given, formData } = await mounted({ request: loginRequest() });
    await button().trigger("click");
    await browser.current().answer();
    expect(formData.value.passkey).toBe(ANSWER);
    given.request = loginRequest("AQID");
    given.errors = { passkey: "Not accepted" };
    await pause();
    expect(formData.value.passkey).toBeUndefined();
    expect(wrapper.findAll("[role=alert]").map((el) => el.text())).toEqual(["Not accepted"]);
  });

  it("without passkeys: a text in place of the button, nothing in a form to sign in", async () => {
    const { wrapper, button, given } = await mounted({ request: addRequest() });
    expect(button().exists()).toBe(false);
    expect(wrapper.find(".as-passkey").text()).toBe("This browser does not support passkeys.");
    given.autofill = true;
    given.request = loginRequest();
    await nextTick();
    expect(wrapper.find(".as-passkey").exists()).toBe(false);
  });

  it("no request: nothing", async () => {
    stubPasskeys();
    const { wrapper } = await mounted({});
    expect(wrapper.find(".as-passkey").exists()).toBe(false);
  });

  it.each(["disabled", "readonly"])("%s: neither a press nor the autofill asks", async (flag) => {
    const browser = stubPasskeys();
    const { button } = await mounted({ request: loginRequest(), autofill: true, [flag]: true });
    expect(button().element.disabled).toBe(true);
    button().element.click();
    await pause(20);
    expect(browser.calls).toEqual([]);
  });

  it("the autofill waits while it is on the page, also in a `<KeepAlive>`", async () => {
    const browser = stubPasskeys();
    const { given, sent } = await mounted({ request: loginRequest(), autofill: true });
    expect(browser.current().mediation).toBe("conditional");
    given.isGone = true;
    await pause(20);
    expect(browser.open()).toEqual([]);
    given.isGone = false;
    await pause(20);
    await browser.current().answer();
    expect(sent).toEqual([["passkey", { passkey: ANSWER }]]);
  });

  it.each([
    ["with passkeys", true, true],
    ["without", false, false],
  ])("server HTML, then a browser %s", async (_, hasPasskeys, showsButton) => {
    const given = { request: loginRequest(), autofill: true };
    const make = () => createSSRApp(pageOf({ ...given }).page);
    const browser = stubPasskeys();
    const html = await renderToString(make());
    expect(html).toContain("Use a passkey");
    expect(browser.calls).toEqual([]);
    if (!hasPasskeys) removePasskeys();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const root = document.createElement("div");
    root.innerHTML = html;
    const app = make();
    app.mount(root);
    unmount = () => app.unmount();
    await pause();
    expect([warn.mock.calls, error.mock.calls]).toEqual([[], []]);
    expect(root.querySelector(".as-passkey-btn") !== null).toBe(showsButton);
    expect(browser.open()).toHaveLength(hasPasskeys ? 1 : 0);
  });
});
