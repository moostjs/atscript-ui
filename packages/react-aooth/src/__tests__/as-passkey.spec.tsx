import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { AsForm, createAsFormDef, createDefaultTypes } from "@atscript/react-form";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { click, settle, unmountAll } from "../../../react-form/src/__tests__/helpers";
import {
  addRequest,
  ANSWER,
  loginRequest,
  pause,
  removePasskeys,
  stubPasskeys,
} from "../../../ui-core/src/__tests__/passkey-browser";
import { AsPasskey, type AsPasskeyProps } from "../index";
import { PasskeyForm } from "./fixtures/aooth-forms.as";
import { renderForm } from "./form-helpers";

type Own = Pick<AsPasskeyProps, "request" | "autofill" | "disabled" | "readonly">;

beforeEach(removePasskeys);
afterEach(async () => {
  // The calls that go on end with their components.
  unmountAll();
  await pause(20);
  vi.restoreAllMocks();
});

/** What the server sends stands in the form's context. */
async function rendered({ request, autofill, ...own }: Own, errors?: Record<string, string>) {
  const onAction = vi.fn();
  // The context as attributes, which `@ui.form.fn.attr` does in an app.
  let given: Own = { request, autofill };
  const Passkey = (props: AsPasskeyProps) => (
    <StrictMode>
      <AsPasskey {...props} {...own} {...given} />
    </StrictMode>
  );
  const page = await renderForm(PasskeyForm, Passkey, { onAction, errors });
  const { container } = page;
  return {
    ...page,
    onAction,
    button: () => container.querySelector<HTMLButtonElement>(".as-passkey-btn"),
    alerts: () => [...container.querySelectorAll("[role=alert]")].map((el) => el.textContent),
    /** Another answer of the server. */
    answer: async (next: Own, nextErrors?: Record<string, string>) => {
      given = next;
      await page.set({ errors: nextErrors ?? {}, formContext: { answer: next } });
      await pause();
      await settle();
    },
  };
}

describe("AsPasskey", () => {
  it("one press asks, writes the answer, then runs the field's action with it", async () => {
    const browser = stubPasskeys();
    const { container, button, onAction } = await rendered({ request: loginRequest() });
    expect(button()!.textContent).toBe("Use a passkey");
    expect([button()!.type, button()!.getAttribute("aria-busy")]).toEqual(["button", "false"]);
    expect(container.querySelector(".as-passkey-icon")!.getAttribute("aria-hidden")).toBe("true");
    expect(container.querySelector(".as-field-action-link")).toBeNull();
    await click(button());
    expect(button()!.getAttribute("aria-busy")).toBe("true");
    expect(button()!.getAttribute("aria-disabled")).toBe("true");
    // It keeps the focus.
    expect(button()!.disabled).toBe(false);
    await browser.current().answer();
    await settle();
    expect(onAction.mock.calls).toEqual([["passkey", { passkey: ANSWER }]]);
    expect(button()!.getAttribute("aria-busy")).toBe("false");
    // Nothing of it in the page.
    expect(container.innerHTML).not.toMatch(/AQID|AAAA|shop/);
  });

  it("our error is tied to the button and announced, next to the server's own", async () => {
    const browser = stubPasskeys();
    const { button, alerts } = await rendered(
      { request: addRequest() },
      { passkey: "Refused", __form: "Of the form" },
    );
    await click(button());
    await browser.current().fail("InvalidStateError");
    await settle();
    const text = "This device already has a passkey for this account.";
    expect(alerts().join()).toContain(text);
    expect(alerts().join()).toContain("Refused");
    expect(alerts().join()).toContain("Of the form");
    const described = button()!.getAttribute("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
      text,
      "Refused",
    ]);
  });

  it("a refused answer: the field is empty, the server's error at it is there", async () => {
    const browser = stubPasskeys();
    const { button, alerts, data, answer } = await rendered({ request: loginRequest() });
    await click(button());
    await browser.current().answer();
    expect(data.passkey).toBe(ANSWER);
    await answer({ request: loginRequest("AQID") }, { passkey: "Not accepted" });
    expect(data.passkey).toBeUndefined();
    expect(alerts()).toEqual(["Not accepted"]);
  });

  it("without passkeys: a text in place of the button, nothing in a form to sign in", async () => {
    const add = await rendered({ request: addRequest() });
    expect(add.button()).toBeNull();
    expect(add.container.querySelector(".as-passkey")!.textContent).toBe(
      "This browser does not support passkeys.",
    );
    const login = await rendered({ request: loginRequest(), autofill: true });
    expect(login.container.querySelector(".as-passkey")).toBeNull();
    const none = await rendered({});
    expect(none.container.querySelector(".as-passkey")).toBeNull();
  });

  it.each(["disabled", "readonly"])("%s: neither a press nor the autofill asks", async (flag) => {
    const browser = stubPasskeys();
    const { button } = await rendered({ request: loginRequest(), autofill: true, [flag]: true });
    expect(button()!.disabled).toBe(true);
    await click(button());
    await pause(20);
    expect(browser.calls).toEqual([]);
  });

  it("the autofill waits while it is on the page, and runs the action with the pick", async () => {
    const browser = stubPasskeys();
    const { onAction, unmount } = await rendered({ request: loginRequest(), autofill: true });
    await pause(20);
    expect(browser.current().mediation).toBe("conditional");
    await browser.current().answer();
    expect(onAction.mock.calls).toEqual([["passkey", { passkey: ANSWER }]]);
    const other = await rendered({ request: loginRequest(), autofill: true });
    await pause(20);
    expect(browser.open()).toHaveLength(1);
    other.unmount();
    unmount();
    await pause(20);
    expect(browser.open()).toEqual([]);
  });

  it.each([
    ["with passkeys", true],
    ["without", false],
  ])("server HTML, then a browser %s", async (_, hasPasskeys) => {
    const { def, formData } = createAsFormDef(PasskeyForm);
    const request = loginRequest();
    const Passkey = (props: AsPasskeyProps) => <AsPasskey {...props} request={request} autofill />;
    const page = (
      <AsForm
        def={def}
        formData={formData}
        types={createDefaultTypes()}
        components={{ passkey: Passkey }}
      />
    );
    const browser = stubPasskeys();
    const html = renderToString(page);
    expect(html).toContain("Use a passkey");
    expect(browser.calls).toEqual([]);
    if (!hasPasskeys) removePasskeys();
    const onRecoverableError = vi.fn();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const container = document.body.appendChild(document.createElement("div"));
    container.innerHTML = html;
    const root = hydrateRoot(container, page, { onRecoverableError });
    await settle();
    await pause(20);
    expect([onRecoverableError.mock.calls, error.mock.calls]).toEqual([[], []]);
    expect(container.querySelector(".as-passkey-btn") !== null).toBe(hasPasskeys);
    expect(browser.open()).toHaveLength(hasPasskeys ? 1 : 0);
    root.unmount();
  });
});
