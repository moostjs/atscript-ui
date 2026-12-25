// Section 37 — `AsPasskey` and `@ui.form.submit.hidden` on `/forms-demo/aooth-components`,
// Section D: a form that adds a passkey and one that signs in with it. Chromium has a virtual
// authenticator (a DevTools command), so the browser's own code makes and uses the passkey.
// `/wf-demo/passkey-refused` has the server that refuses each of them.

import { expect, test, type Page } from "../fixtures";

const NO_PASSKEYS = "This browser does not support passkeys.";

/** A device with passkeys, which answers by itself. */
async function addDevice(page: Page) {
  const device = await page.context().newCDPSession(page);
  await device.send("WebAuthn.enable");
  await device.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

async function open(page: Page) {
  await page.goto("/forms-demo/aooth-components");
  await page.waitForLoadState("networkidle");
  const form = (i: 0 | 1) => page.getByTestId(`aooth-components-section-d-form-${i}`);
  return {
    add: form(0),
    login: form(1),
    actions: page.getByTestId("aooth-components-section-d-actions"),
  };
}

test.describe("Section 37 — passkeys", () => {
  test("adds one, then signs in with it", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "The virtual authenticator is one of Chromium.");
    await addDevice(page);
    const { add, login, actions } = await open(page);
    await add.getByRole("button", { name: "Create a passkey" }).click();
    await expect(actions).toHaveText('[["passkey","answer"]]');
    await login.getByRole("button", { name: "Sign in with a passkey" }).click();
    await expect(actions).toHaveText('[["passkey","answer"],["passkey","answer"]]');
    await expect(page.locator(".as-passkey-error")).toHaveCount(0);
  });

  test("a workflow that refuses each: after three from the autofill the button alone", async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== "chromium", "The virtual authenticator is one of Chromium.");
    await addDevice(page);
    const { add, actions } = await open(page);
    await add.getByRole("button", { name: "Create a passkey" }).click();
    await expect(actions).toContainText("answer");

    const answers: string[] = [];
    page.on("request", (request) => {
      const body = request.url().includes("/api/wf") ? request.postData() : null;
      if (body?.includes("clientDataJSON")) answers.push(body);
    });
    await page.goto("/wf-demo/passkey-refused");
    await expect.poll(() => answers.length).toBe(3);
    // Without a limit there are dozens more by then.
    await page.waitForTimeout(1500);
    expect(answers).toHaveLength(3);
    const refusal = page.getByText("We do not know this passkey.");
    await expect(refusal).toHaveCount(1);

    await page.getByRole("button", { name: "Sign in with a passkey" }).click();
    await expect.poll(() => answers.length).toBe(4);
    await page.waitForTimeout(500);
    expect(answers).toHaveLength(4);
    await expect(refusal).toHaveCount(1);
  });

  test("a browser without passkeys: a text, and nothing in the form to sign in", async ({
    page,
  }) => {
    await page.addInitScript(() => Reflect.deleteProperty(window, "PublicKeyCredential"));
    const { add, login } = await open(page);
    await expect(add.locator(".as-passkey")).toHaveText(NO_PASSKEYS);
    await expect(login.locator(".as-passkey")).toHaveCount(0);
  });

  test("without a submit button Enter sends nothing", async ({ page }) => {
    const { add, login, actions } = await open(page);
    await expect(add.locator("[type=submit]")).toHaveCount(0);
    await add.locator("input").press("Enter");
    // The same key in the form next to it, which has a button.
    await login.locator("input").fill("ann");
    await login.locator("input").press("Enter");
    await expect(actions).toHaveText('["submit"]');
  });
});
