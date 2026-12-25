import { getUiTexts } from "@atscript/ui";
import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { consentRow, parseConsentText, toggleConsent } from "./consent";
import { createCopyText } from "./copy";
import { createQrCode } from "./qr-code";
import { evaluatePasswordPolicies } from "./rules";

const { t } = getUiTexts();
const flush = () => new Promise((done) => setTimeout(done));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("consents", () => {
  it("links only safe addresses", () => {
    expect(parseConsentText("See [terms](https://a.b/c), [mail](mailto:x@y.z)")).toEqual([
      { kind: "text", value: "See " },
      { kind: "link", label: "terms", href: "https://a.b/c" },
      { kind: "text", value: ", " },
      { kind: "link", label: "mail", href: "mailto:x@y.z" },
    ]);
    for (const text of ["[x](javascript:alert)", "[x](//evil)", "[x](data:text/html,1)"]) {
      expect(parseConsentText(text)).toEqual([{ kind: "text", value: text }]);
    }
  });

  it("keeps the order of the clicks and the array of an unchanged choice", () => {
    const ids = ["b"];
    expect(toggleConsent(ids, "a", true)).toEqual(["b", "a"]);
    expect(toggleConsent(ids, "b", false)).toEqual([]);
    expect(toggleConsent(ids, "b", true)).toBe(ids);
    expect(toggleConsent(ids, "a", false)).toBe(ids);
  });
});

describe("consentRow", () => {
  const terms = { id: "terms & more", text: "", required: "Terms are mandatory" };
  const group = { value: [], inputId: "in", showErrors: true, describedBy: "hint" };

  it("a missing required consent has its own message, once the group shows errors", () => {
    const row = { inputId: "in-terms___more", errorId: "in-terms___more-err", checked: false };
    expect(consentRow(terms, group)).toEqual({
      ...row,
      error: "Terms are mandatory",
      describedBy: "in-terms___more-err",
    });
    const quiet = { ...row, error: undefined, describedBy: "hint" };
    expect(consentRow(terms, { ...group, showErrors: false })).toEqual(quiet);
    expect(consentRow({ ...terms, required: "" }, group)).toEqual(quiet);
    expect(consentRow(terms, { ...group, value: [terms.id] })).toEqual({ ...quiet, checked: true });
  });
});

// WHY: a policy with nothing but its `errorMessage` was a line without a text.
it("a password policy without a description is told by its error message", () => {
  const rule = "(p) => p.length > 2";
  const texts = evaluatePasswordPolicies(
    [
      { rule, description: "3 characters", errorMessage: "Too short" },
      { rule, errorMessage: "Too short" },
      { rule },
    ],
    "ab",
  );
  expect(texts.map(({ description }) => description)).toEqual(["3 characters", "Too short", ""]);
});

describe("createQrCode", () => {
  function setup(load?: () => Promise<never>) {
    const answers: ((svg: string) => void)[] = [];
    const toString = vi.fn(() => new Promise<string>((done) => answers.push(done)));
    const uri = ref<string | undefined>("otpauth://x?secret=A%20B&issuer=y");
    const code = createQrCode({
      uri: () => uri.value,
      size: () => 100,
      errorCorrection: () => "M",
      load: load ?? (async () => ({ default: { toString } })),
      t,
    });
    return { uri, code, answers, toString };
  }

  it("renders once started; an overtaken or stopped rendering does not land", async () => {
    const { uri, code, answers, toString } = setup();
    await flush();
    expect(toString).not.toHaveBeenCalled();
    const stop = code.start();
    await flush();
    expect(code.secret.value).toBe("A B");
    uri.value = "plain";
    await nextTick();
    await flush();
    answers[1]!("new");
    await flush();
    answers[0]!("old");
    await flush();
    expect([code.svg.value, code.secret.value]).toEqual(["new", undefined]);
    uri.value = "third";
    await nextTick();
    await flush();
    stop();
    answers[2]!("late");
    await flush();
    expect(code.svg.value).toBe("new");
  });

  it("says so when the renderer is not installed", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const { code } = setup(() => Promise.reject(new Error("missing")));
    code.start();
    await flush();
    expect(code.error.value).toContain("qrcode");
    expect(code.secret.value).toBeUndefined();
  });
});

describe("createCopyText", () => {
  it("shows the copy for a moment, and a stop leaves no timer", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn(async (_text: string) => {});
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    const copy = createCopyText(() => "abc", t);
    copy.start()();
    const stop = copy.start();
    await copy.copy();
    expect(writeText).toHaveBeenCalledWith("abc");
    expect(copy.copied.value).toBe(true);
    vi.advanceTimersByTime(1500);
    expect(copy.copied.value).toBe(false);
    await copy.copy();
    stop();
    expect([copy.copied.value, vi.getTimerCount()]).toEqual([false, 0]);
    writeText.mockRejectedValue(new Error("denied"));
    copy.start();
    await copy.copy();
    expect(copy.error.value).toBe(t("UI_AOOTH_COPY_FAILED"));
  });
});
