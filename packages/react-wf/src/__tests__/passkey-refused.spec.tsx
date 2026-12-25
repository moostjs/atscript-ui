import { StrictMode } from "react";
import { createDefaultTypes } from "@atscript/react-form";
import { installDynamicResolver } from "@atscript/ui-fns";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANSWER,
  loginRequest,
  pause,
  removePasskeys,
  stubPasskeys,
} from "../../../ui-core/src/__tests__/passkey-browser";
import { unmountAll } from "../../../react-form/src/__tests__/helpers";
import { AsPasskey } from "../../../react-aooth/src/index";
import { AsWfForm } from "../index";
import { PasskeyStep } from "./fixtures/passkey-step.as";
import { button, click, render, server, settle, step } from "./helpers";

installDynamicResolver();
const types = createDefaultTypes();
const components = { AsPasskey };
const REFUSED = "We do not know this passkey.";

beforeEach(removePasskeys);
afterEach(async () => {
  unmountAll();
  await pause(20);
  vi.restoreAllMocks();
});

/** A workflow that refuses each passkey: a new challenge, and `errors`. */
async function open(errors: Record<string, string>, autofill = false) {
  const browser = stubPasskeys();
  const answer = (challenge: string, refused?: Record<string, string>) =>
    step(PasskeyStep, {
      errors: refused,
      context: { passkey: loginRequest(challenge), autofill },
    });
  const { requests, fetch } = server(
    answer("AAAA"),
    ...["AAAB", "AAAC", "AAAD"].map((challenge) => answer(challenge, errors)),
  );
  const { container } = await render(
    <StrictMode>
      <AsWfForm path="/wf" name="login" types={types} components={components} fetch={fetch} />
    </StrictMode>,
  );
  await pause(20);
  return {
    browser,
    container,
    press: () => click(button(container, "Use a passkey")),
    /** The browser's answer goes out, and the server refuses it. */
    refuse: async () => {
      const before = requests.length;
      await browser.current().answer();
      await settle();
      await pause(20);
      await settle();
      expect(requests).toHaveLength(before + 1);
      expect(JSON.stringify(requests.at(-1)!.body)).toContain(JSON.stringify(ANSWER));
    },
    alerts: () =>
      [...container.querySelectorAll("[role=alert]")].map((el) => el.textContent?.trim()),
  };
}

describe("a passkey the workflow refuses", () => {
  it("the server's text is there until the next press, each time", async () => {
    const { press, refuse, alerts } = await open({ passkey: REFUSED });
    for (let i = 0; i < 3; i++) {
      await press();
      expect(alerts()).toEqual([]);
      await refuse();
      expect(alerts()).toEqual([REFUSED]);
    }
  });

  it("the same with the autofill, which goes on", async () => {
    const { browser, refuse, alerts } = await open({ passkey: REFUSED }, true);
    for (let i = 0; i < 3; i++) {
      expect(browser.current().mediation).toBe("conditional");
      await refuse();
      expect(alerts()).toEqual([REFUSED]);
    }
    expect(browser.open()).toEqual([]);
  });

  it("an error of the form, or of another field, is shown where it always is", async () => {
    const { container, press, refuse } = await open({ __form: "Try later", username: "Unknown" });
    for (let i = 0; i < 2; i++) {
      await press();
      await refuse();
      const texts = container.textContent!;
      expect(texts.split("Try later")).toHaveLength(2);
      expect(texts.split("Unknown")).toHaveLength(2);
      expect(container.querySelector(".as-passkey-error")).toBeNull();
    }
  });
});
