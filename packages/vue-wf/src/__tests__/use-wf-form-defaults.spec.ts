import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises } from "@vue/test-utils";
import { defineAnnotatedType, type TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import {
  StaticFieldResolver,
  UI_FORM_FN_VALUE,
  defaultResolver,
  setResolver,
  type TResolveOptions,
} from "@atscript/ui";
import { mockFetch, mockInputRequired, mountComposable } from "./helpers";

// A workflow step's form starts as a new form does: its `@meta.default` /
// `@ui.form.fn.value` defaults read the step's context (`@wf.context.pass`).

/** Evaluates `@ui.form.fn.value` as `@atscript/ui-fns` does — the resolver an app installs. */
class FnValueResolver extends StaticFieldResolver {
  override resolveFieldProp<T>(
    prop: TAtscriptAnnotatedType,
    fnKey: string,
    staticKey: string | undefined,
    scope: object,
    opts?: TResolveOptions<T>,
  ): T | undefined {
    const src =
      fnKey === UI_FORM_FN_VALUE ? prop.metadata.get(fnKey as keyof AtscriptMetadata) : undefined;
    if (typeof src !== "string") return super.resolveFieldProp(prop, fnKey, staticKey, scope, opts);
    const { v, data, context, entry } = scope as Record<string, unknown>;
    const fn = new Function(`return (${src})`)() as (...args: unknown[]) => T | undefined;
    return fn(v, data, context, entry);
  }
}

function text(fnValue?: string) {
  const h = defineAnnotatedType().designType("string");
  if (fnValue) h.annotate(UI_FORM_FN_VALUE as keyof AtscriptMetadata, fnValue as never);
  return h.$type;
}

function form(label: string, props: Record<string, TAtscriptAnnotatedType>) {
  const h = defineAnnotatedType("object");
  for (const [name, prop] of Object.entries(props)) h.prop(name, prop);
  h.annotate("meta.label", label as never);
  return h.$type;
}

const RecoverForm = form("Recover", {
  email: text("(v, data, ctx) => ctx.public?.defaults?.email"),
  note: text(),
});
const CodeForm = form("Code", {
  sentTo: text("(v, data, ctx) => ctx.public?.sentTo"),
  code: text(),
});
const prefilled = (email: string) => ({ context: { public: { defaults: { email } } } });

beforeAll(() => setResolver(new FnValueResolver()));
afterAll(() => setResolver(defaultResolver));
beforeEach(() => {
  vi.restoreAllMocks();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("useWfForm — a step's form starts as a new form", () => {
  it("a field's @ui.form.fn.value reads the step's context: the form starts with its value", async () => {
    mockFetch([mockInputRequired(RecoverForm, prefilled("alice@example.test"))]);
    const { result } = mountComposable({ path: "/api/wf", name: "auth/recover" });
    await flushPromises();

    expect(result.formData.value).toEqual({ value: { email: "alice@example.test", note: "" } });
  });

  it("a context without the value: the field starts as a new form's empty string", async () => {
    mockFetch([mockInputRequired(RecoverForm, { context: { public: {} } })]);
    const { result } = mountComposable({ path: "/api/wf", name: "auth/recover" });
    await flushPromises();

    expect(result.formData.value).toEqual({ value: { email: "", note: "" } });
  });

  it("the same step paused again with an error keeps what the user typed: no re-seed", async () => {
    mockFetch([
      mockInputRequired(RecoverForm, prefilled("alice@example.test")),
      mockInputRequired(RecoverForm, {
        ...prefilled("alice@example.test"),
        errors: { email: "Unknown address" },
      }),
    ]);
    const { result } = mountComposable({ path: "/api/wf", name: "auth/recover" });
    await flushPromises();
    const data = result.formData.value as { value: Record<string, unknown> };
    data.value.email = "bob@example.test";

    await result.submit(data.value);
    await flushPromises();

    expect(result.formData.value).toBe(data);
    expect(data.value.email).toBe("bob@example.test");
    expect(result.errors.value).toEqual({ email: "Unknown address" });
  });

  it("a new step's form starts from that step's context", async () => {
    mockFetch([
      mockInputRequired(RecoverForm, prefilled("alice@example.test")),
      mockInputRequired(CodeForm, { context: { public: { sentTo: "a***@example.test" } } }),
    ]);
    const { result } = mountComposable({ path: "/api/wf", name: "auth/recover" });
    await flushPromises();
    const key = result.formKey.value;

    await result.submit({ email: "alice@example.test", note: "" });
    await flushPromises();

    expect(result.formKey.value).toBe(key + 1);
    expect(result.formData.value).toEqual({ value: { sentTo: "a***@example.test", code: "" } });
  });
});
