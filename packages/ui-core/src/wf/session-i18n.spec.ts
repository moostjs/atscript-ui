import { afterEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { defineAnnotatedType, translateServed } from "@atscript/typescript/utils";
import type { FormDef } from "@atscript/ui";
import { createAppTexts } from "../locale";
import { createWfSession, type UseWfFormOptions } from "./session";
import { LoginForm } from "../__tests__/fixtures/login-form.as";
import { MfaForm } from "../__tests__/fixtures/mfa-form.as";
import { mockFetch, mockInputRequired } from "../__tests__/wf-helpers";

const Form = defineAnnotatedType("object").prop(
  "name",
  defineAnnotatedType().designType("string").$type,
).$type;

/** An `inputRequired` answer whose form schema carries served texts. */
function withTexts(texts: Record<string, string>) {
  const answer = mockInputRequired(Form);
  (answer.inputRequired.payload as { $i18n?: unknown }).$i18n = texts;
  return answer;
}

function wfWith(opts: Partial<UseWfFormOptions>, locale?: () => string | undefined) {
  const { texts } = createAppTexts({ locale: locale ?? (() => undefined) });
  const { wf } = createWfSession({ path: "/wf", name: "flow", ...opts }, { texts });
  return { wf, t: texts.t };
}

const headersOf = (init?: RequestInit) => (init?.headers ?? {}) as Record<string, string>;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("createWfSession — locale", () => {
  it("sends Accept-Language from the provided locale on start, submit and resume", async () => {
    const { calls } = mockFetch([mockInputRequired(Form), mockInputRequired(Form), {}]);
    const lang = ref("de");
    const { wf } = wfWith({ initialToken: "tok" }, () => lang.value);
    await wf.start();
    await wf.submit({ name: "a" });
    lang.value = "fr";
    await wf.retry();
    expect(calls.map((c) => headersOf(c.init)["Accept-Language"])).toEqual(["de", "de", "fr"]);
    expect(headersOf(calls[0].init)["Content-Type"]).toBe("application/json");
  });

  it("keeps the app's own Accept-Language header, whatever its case", async () => {
    const { calls } = mockFetch([mockInputRequired(Form)]);
    const { wf } = wfWith({ fetchOptions: { headers: { "accept-language": "it" } } }, () => "de");
    await wf.start();
    const headers = headersOf(calls[0].init);
    expect(headers["accept-language"]).toBe("it");
    expect(headers["Accept-Language"]).toBeUndefined();
  });

  it("sends the headers as they are at each request", async () => {
    const { calls } = mockFetch([mockInputRequired(Form), {}]);
    const options: Partial<UseWfFormOptions> = { fetchOptions: { headers: { "x-key": "1" } } };
    const { texts } = createAppTexts({ locale: () => undefined });
    const { wf } = createWfSession(
      {
        path: "/wf",
        name: "flow",
        get fetchOptions() {
          return options.fetchOptions;
        },
      },
      { texts },
    );
    await wf.start();
    options.fetchOptions = { headers: { "x-key": "2" } };
    await wf.submit({});
    expect(calls.map((c) => headersOf(c.init)["x-key"])).toEqual(["1", "2"]);
  });

  it("sends no Accept-Language without a locale", async () => {
    const { calls } = mockFetch([mockInputRequired(Form)]);
    const { wf } = wfWith({});
    await wf.start();
    expect(Object.keys(headersOf(calls[0].init))).toEqual(["Content-Type"]);
  });
});

describe("createWfSession — the language is switched during a step", () => {
  /** The step's form, each text of it with a mark for the language. */
  const stepIn = (language: string, errors?: Record<string, string>, type = LoginForm) => {
    const answer = mockInputRequired(type, errors && { errors });
    const { value } = translateServed(answer, (text) => `${text} ${language}`);
    Object.assign(value.inputRequired.payload, { $i18n: {} });
    return value;
  };
  const labelOf = (wf: { formDef: { value: FormDef | null } }) =>
    wf.formDef.value!.fields[0]!.prop.metadata.get("meta.label");

  // WHY: a submit the server sends back emptied the form when the language was another one.
  it.each([
    ["at a field", { username: "Unknown" }],
    ["of the form as a whole", { __form: "Wrong" }],
  ])("keeps the form of a step sent back with an error %s", async (_, errors) => {
    const lang = ref("de");
    const { texts } = createAppTexts({ locale: () => lang.value });
    mockFetch([
      stepIn("de"),
      stepIn("fr", errors),
      stepIn("fr", { __form: "Wrong" }, MfaForm as never),
    ]);
    const { wf } = createWfSession({ path: "/wf", name: "flow" }, { texts });
    await wf.start();
    const [key, data] = [wf.formKey.value, wf.formData.value];
    lang.value = "fr";
    await wf.submit({ username: "ada" });
    expect([wf.formKey.value, wf.formData.value]).toEqual([key, data]);
    expect(wf.formData.value).toBe(data);
    expect(labelOf(wf)).toMatch(/ fr$/);
    await wf.submit({ username: "ada" });
    expect(wf.formKey.value).toBe(key + 1);
    expect(wf.formData.value).not.toBe(data);
  });

  // WHY: a step may ask for the same with another text: a code by mail, then one by phone. The
  // first code was in the second step, when the user had switched the language in between.
  it.each([
    ["the same", "en"],
    ["another", "de"],
  ])("another text without an error is another step, in %s language", async (_, next) => {
    mockFetch([stepIn("by mail"), stepIn("by phone")]);
    const lang = ref("en");
    const { wf } = wfWith({}, () => lang.value);
    await wf.start();
    const [key, data] = [wf.formKey.value, wf.formData.value];
    lang.value = next;
    await wf.submit({});
    expect(wf.formKey.value).toBe(key + 1);
    expect(wf.formData.value).not.toBe(data);
  });
});

describe("createWfSession — served texts", () => {
  it("merges a form schema's $i18n into the app's texts for the request's locale", async () => {
    mockFetch([withTexts({ UI_FORM_SUBMIT: "Absenden", Name: "Name (de)" })]);
    const { wf, t } = wfWith({}, () => "de");
    expect(t("UI_FORM_SUBMIT")).toBe("Submit");
    await wf.start();
    expect(t("UI_FORM_SUBMIT")).toBe("Absenden");
    expect(t("Name")).toBe("Name (de)");
  });

  it("marks a form schema that carries $i18n as served: its texts are not translated again", async () => {
    mockFetch([
      withTexts({ UI_FORM_SUBMIT: "Absenden" }),
      mockInputRequired(Form, { token: "t2" }),
    ]);
    const { wf } = wfWith({}, () => "de");
    await wf.start();
    expect(wf.formDef.value?.served).toBe(true);
    // a schema without `$i18n` is untranslated source: the app's `t` words it
    await wf.submit({ name: "a" });
    expect(wf.formDef.value?.served).toBeUndefined();
  });

  it("texts answering the app's own Accept-Language don't land in the provider's locale", async () => {
    mockFetch([withTexts({ UI_FORM_SUBMIT: "Invia" })]);
    const { wf, t } = wfWith(
      { fetchOptions: { headers: { "Accept-Language": "it" } } },
      () => "de",
    );
    await wf.start();
    expect(t("UI_FORM_SUBMIT")).toBe("Submit");
  });

  it("a late answer for a previous locale lands in that locale, not the current one", async () => {
    let answer!: (r: Response) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise<Response>((resolve) => (answer = resolve))),
    );
    const lang = ref("de");
    const { wf, t } = wfWith({}, () => lang.value);
    const started = wf.start();
    lang.value = "fr"; // the user switches before the answer arrives
    answer({ ok: true, json: async () => withTexts({ UI_FORM_SUBMIT: "Absenden" }) } as Response);
    await started;
    await nextTick();
    expect(t("UI_FORM_SUBMIT")).toBe("Submit");
    lang.value = "de";
    expect(t("UI_FORM_SUBMIT")).toBe("Absenden");
  });

  it("network-error texts come from the served dict, else English", async () => {
    const fail = (status: number) =>
      vi.fn(async () => ({ ok: false, status, json: async () => null }) as unknown as Response);
    mockFetch([withTexts({ UI_WF_STATUS_410: "Sitzung abgelaufen." })]);
    const { wf } = wfWith({}, () => "de");
    await wf.start();
    vi.stubGlobal("fetch", fail(404));
    await wf.submit({ name: "x" });
    expect((wf.error.value as { message: string }).message).toBe(
      "We couldn't find what you're looking for.",
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw "offline";
      }),
    );
    await wf.submit({ name: "x" });
    expect((wf.error.value as { message: string }).message).toBe("Network error");
    // Last: it ends the run.
    vi.stubGlobal("fetch", fail(410));
    await wf.submit({ name: "x" });
    expect((wf.error.value as { message: string }).message).toBe("Sitzung abgelaufen.");
  });
});
