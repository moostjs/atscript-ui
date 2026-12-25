import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from "vitest";
import { StrictMode } from "react";
import { button, click, markupOf, settle } from "../../../react-form/src/__tests__/helpers";
import {
  AsCopy,
  AsPasswordRules,
  AsQrCode,
  AsSsoProviders,
  type AsCopyProps,
  type AsPasswordRulesProps,
  type AsQrCodeProps,
  type AsSsoProvider,
  type AsSsoProvidersProps,
  useAsSsoProviders,
} from "../index";
import { CodesForm, SignInForm, TextForm } from "./fixtures/aooth-forms.as";
import { renderForm } from "./form-helpers";

const { toString } = vi.hoisted(() => ({ toString: vi.fn() }));
vi.mock("qrcode", () => ({ default: { toString } }));

let writeText: MockInstance<(text: string) => Promise<void>>;
beforeEach(() => {
  toString
    .mockReset()
    .mockImplementation(async (text: string) => `<svg data-text="${text}"></svg>`);
  writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("AsCopy", () => {
  it("copies the text and says so for a moment", async () => {
    const { container } = await renderForm(TextForm, AsCopy, { value: { text: "https://a.b" } });
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const copy = button(container, "Copy");
    expect(container.querySelector<HTMLInputElement>("input")!.value).toBe("https://a.b");
    copy.click();
    await vi.advanceTimersByTimeAsync(100);
    expect(writeText).toHaveBeenCalledWith("https://a.b");
    expect(copy.getAttribute("aria-label")).toBe("Copied");
    expect(copy.classList).toContain("copied");
    await vi.advanceTimersByTimeAsync(1500);
    expect(copy.getAttribute("aria-label")).toBe("Copy");
  });

  it("says when it could not, and has nothing to copy without a text", async () => {
    writeText.mockRejectedValue(new Error("no"));
    const { container, data } = await renderForm(TextForm, AsCopy, {
      locale: { translate: (id) => (id === "UI_AOOTH_COPY" ? "Kopieren" : undefined) },
    });
    const copy = button(container, "Kopieren");
    expect(copy.disabled).toBe(true);
    data.text = "x";
    await settle();
    await click(copy);
    expect(container.querySelector("[role=alert]")!.textContent).toMatch(/copy/i);
  });

  it("the text is in its input alone", async () => {
    const { container } = await renderForm(TextForm, AsCopy, { value: { text: "secret-link" } });
    expect(container.querySelector("input")!.value).toBe("secret-link");
    expect(markupOf(container)).not.toContain("secret-link");
  });

  it("selects the text when it gets the focus; its labels can be given", async () => {
    const Own = (props: AsCopyProps) => <AsCopy {...props} copyLabel="Take it" />;
    const { container } = await renderForm(TextForm, Own, { value: { text: "abc" } });
    const input = container.querySelector<HTMLInputElement>("input")!;
    input.focus();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
    // The first click keeps it: the browser does not get to drop it.
    const click = new MouseEvent("mouseup", { bubbles: true, cancelable: true });
    input.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(button(container, "Take it")).toBeDefined();
  });
});

describe("AsCopy with multiline", () => {
  const CODES = "7K2M-QX4T-9B0R-HZ5E\n3WPD-8NVC-J6YA-1TGK\nX4RF-20MS-KQ7B-VE9H";
  const Lines = (props: AsCopyProps) => <AsCopy {...props} multiline />;

  it("shows the text line by line, and copies it as it is", async () => {
    const { container } = await renderForm(CodesForm, Lines, { value: { text: CODES } });
    expect(container.querySelector("pre")!.textContent).toBe(CODES);
    expect(container.querySelector("input")).toBeNull();
    const copy = button(container, "Copy");
    await click(copy);
    expect(writeText).toHaveBeenCalledWith(CODES);
    expect(copy.getAttribute("aria-label")).toBe("Copied");
  });

  it("a screen reader finds it by the field's label and description", async () => {
    const { container } = await renderForm(CodesForm, Lines, { value: { text: CODES } });
    const text = container.querySelector("pre")!;
    const named = (attribute: string) =>
      container.querySelector(`[id="${text.getAttribute(attribute)}"]`)?.textContent;
    expect(text.getAttribute("role")).toBe("group");
    expect(named("aria-labelledby")).toBe("Recovery codes");
    expect(named("aria-describedby")).toBe("Each works once");
    // A `<label>` names a control only, and there is none.
    expect(container.querySelector("label")).toBeNull();
  });

  it("without a text there is nothing to copy; a refused copy says so", async () => {
    writeText.mockRejectedValue(new Error("no"));
    const { container, data } = await renderForm(CodesForm, Lines, { value: { text: "" } });
    const copy = button(container, "Copy");
    expect(copy.disabled).toBe(true);
    data.text = CODES;
    await settle();
    await click(copy);
    expect(container.querySelector("[role=alert]")!.textContent).toMatch(/copy/i);
  });

  it("without it the one line is as it was", async () => {
    const { container } = await renderForm(CodesForm, AsCopy, { value: { text: "abc" } });
    const row = container.querySelector(".as-copy-row")!;
    expect(row.firstElementChild!.matches("input.as-copy-input[type=text][readonly]")).toBe(true);
    expect(container.querySelector("label")!.htmlFor).toBe(row.firstElementChild!.id);
    expect(container.querySelector("pre, .as-copy-block")).toBeNull();
  });
});

describe("AsQrCode", () => {
  const URI = "otpauth://totp/a?secret=ABC%20D&issuer=x";

  it("draws the text, with the secret to type in", async () => {
    const { container, data } = await renderForm(TextForm, AsQrCode, { value: { text: URI } });
    expect(toString).toHaveBeenCalledWith(URI, {
      type: "svg",
      margin: 0,
      width: 192,
      errorCorrectionLevel: "M",
    });
    expect(container.querySelector("svg")!.dataset.text).toBe(URI);
    expect(container.querySelector(".as-qr-code-secret")!.textContent).toBe("ABC D");
    data.text = "other";
    await settle();
    expect(container.querySelector("svg")!.dataset.text).toBe("other");
    expect(container.querySelector(".as-qr-code-secret")).toBeNull();
    data.text = undefined;
    await settle();
    expect(container.querySelector(".as-qr-code-stack")).toBeNull();
  });

  it("takes a size, and leaves the secret out", async () => {
    const Own = (props: AsQrCodeProps) => (
      <StrictMode>
        <AsQrCode {...props} size={64} errorCorrection="H" manualSecret={false} />
      </StrictMode>
    );
    const { container } = await renderForm(TextForm, Own, { value: { text: URI } });
    expect(toString).toHaveBeenLastCalledWith(
      URI,
      expect.objectContaining({ width: 64, errorCorrectionLevel: "H" }),
    );
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.querySelector(".as-qr-code-secret")).toBeNull();
  });

  it("neither the text nor its secret is in an attribute", async () => {
    toString.mockResolvedValue("<svg></svg>");
    const { container } = await renderForm(TextForm, AsQrCode, { value: { text: URI } });
    container.querySelector(".as-qr-code-secret")!.remove();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.outerHTML).not.toMatch(/ABC|otpauth/);
  });

  it("says when it cannot draw", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    toString.mockRejectedValue(new Error("too long"));
    const { container } = await renderForm(TextForm, AsQrCode, { value: { text: URI } });
    expect(container.querySelector("[role=alert]")).not.toBeNull();
    expect(container.querySelector("svg")).toBeNull();
  });
});

describe("AsPasswordRules", () => {
  const policies = [
    { rule: "(p) => p.length >= 8", description: "8 characters" },
    { rule: "(p) => /\\d/.test(p)", description: "A digit" },
  ];
  const passed = (root: ParentNode) =>
    [...root.querySelectorAll<HTMLElement>(".as-password-rules-row")].map((row) => [
      row.textContent,
      row.dataset.passed,
    ]);

  it("shows which policies the password meets", async () => {
    const Rules = ({ value, ...props }: AsPasswordRulesProps) => (
      <AsPasswordRules {...props} value={value} policies={policies} password={value as string} />
    );
    const { container, data } = await renderForm(TextForm, Rules, { value: { text: "a1" } });
    const shell = container.querySelector(".as-password-rules")!;
    expect(passed(shell)).toEqual([
      ["8 characters", "false"],
      ["A digit", "true"],
    ]);
    data.text = "";
    await settle();
    expect(passed(shell)).toEqual([
      ["8 characters", "false"],
      ["A digit", "false"],
    ]);
  });

  // WHY: a policy with nothing but its `errorMessage` was a line without a text.
  it("shows the error message of a policy without a description", async () => {
    const Rules = (props: AsPasswordRulesProps) => (
      <AsPasswordRules {...props} policies={[{ rule: "() => false", errorMessage: "Too short" }]} />
    );
    const { container } = await renderForm(TextForm, Rules);
    expect(passed(container)[0]).toEqual(["Too short", "false"]);
  });

  it("the password is nowhere in the page", async () => {
    const Rules = ({ value, ...props }: AsPasswordRulesProps) => (
      <AsPasswordRules {...props} value={value} policies={policies} password={value as string} />
    );
    const { container } = await renderForm(TextForm, Rules, { value: { text: "hunter2-typed" } });
    expect(passed(container)).toContainEqual(["8 characters", "true"]);
    expect(container.outerHTML).not.toContain("hunter2-typed");
  });

  it("shows nothing without policies", async () => {
    const { container } = await renderForm(TextForm, AsPasswordRules);
    expect(container.querySelector(".as-password-rules")).toBeNull();
  });
});

describe("AsSsoProviders", () => {
  const providers: AsSsoProvider[] = [
    { id: "google", text: "Continue with Google", icon: "logo-google" },
    { id: "discord", text: "Discord", secondary: true },
    { id: "apple", text: "Continue with Apple" },
  ];
  const Providers = (props: AsSsoProvidersProps) => (
    <AsSsoProviders {...props} providers={providers} />
  );

  it("one press selects the provider and runs the action with it", async () => {
    const onAction = vi.fn();
    const { container } = await renderForm(SignInForm, Providers, { onAction });
    const texts = (selector: string) =>
      [...container.querySelectorAll(selector)].map((element) => element.textContent);
    expect(texts(".as-sso-provider-btn")).toEqual(["Continue with Google", "Continue with Apple"]);
    expect(texts(".as-sso-provider-chip")).toEqual(["Discord"]);
    expect(texts(".as-sso-providers-divider")).toEqual(["or"]);
    expect(container.querySelector(".logo-google")!.className).toBe(
      "logo-google as-sso-provider-icon",
    );
    await click(button(container, "Discord"));
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("sso", { provider: "discord" });
    // no link for the action beside the buttons
    expect(container.querySelector(".as-field-action-link")).toBeNull();
  });

  // WHY: only `disabled` counted: a press in a read-only field wrote the value and submitted.
  it.each(["disabled", "readonly"])("%s: a press selects nothing", async (flag) => {
    const onAction = vi.fn();
    let select!: () => void;
    const Locked = (props: AsSsoProvidersProps) => {
      const locked = { ...props, providers, [flag]: true };
      const own = useAsSsoProviders(locked);
      select = () => own.select(providers[0]!);
      return <AsSsoProviders {...locked} />;
    };
    const { container, data } = await renderForm(SignInForm, Locked, { onAction });
    expect(container.querySelectorAll(".as-sso-providers button:not(:disabled)")).toHaveLength(0);
    select();
    expect([data.provider, onAction.mock.calls]).toEqual([undefined, []]);
  });

  it("no divider for one kind alone, nothing without providers", async () => {
    const One = (props: AsSsoProvidersProps) => (
      <AsSsoProviders {...props} providers={[providers[1]!]} />
    );
    const one = await renderForm(SignInForm, One);
    expect(one.container.querySelector(".as-sso-providers-divider")).toBeNull();
    const none = await renderForm(SignInForm, AsSsoProviders);
    expect(none.container.querySelector(".as-sso-providers")).toBeNull();
  });
});
