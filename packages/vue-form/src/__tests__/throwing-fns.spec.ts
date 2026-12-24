import { createFormDef } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { DOMWrapper, flushPromises } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { createApp, h, reactive, shallowRef } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { createAsFormDef } from "../index";
import { FailingForm, ThrowingForm, ThrowingOrder } from "./fixtures/throwing-fns.as";
import { fieldOf, sectionOf } from "./helpers";

installDynamicResolver();
afterEach(() => vi.restoreAllMocks());

// WHY: the value is read while the field is made, so a function that throws took the field away.
it.each([true, false])(
  "a computed value that throws is reported (errorHandler: %s), and its field stays and follows the data",
  async (hasHandler) => {
    const def = createFormDef(ThrowingForm);
    const data = reactive({ value: { name: "A", city: "Bonn" } as Record<string, any> });
    const types = createDefaultTypes();
    const handler = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const root = document.createElement("div");
    // Not `mount`: it sets a handler of its own.
    const app = createApp({ render: () => h(AsForm, { def, formData: data, types }) });
    if (hasHandler) app.config.errorHandler = handler;
    app.mount(root);
    await flushPromises();
    const shown = () => fieldOf(new DOMWrapper(root) as never, "City").find("input").element.value;
    const [used, unused] = hasHandler ? [handler, log] : [log, handler];
    expect(used).toHaveBeenCalledTimes(1);
    const error = used.mock.calls[0]!.find((argument) => argument instanceof Error);
    expect(String(error)).toContain("reading 'city'");
    expect(unused).not.toHaveBeenCalled();
    expect(shown()).toBe("Bonn");
    data.value.address = { city: "Rome" };
    await flushPromises();
    expect(data.value.city).toBe("Rome");
    expect(shown()).toBe("Rome");
    app.unmount();
  },
);

// WHY: the functions ran for the defaults without any data, and one that threw left no page.
it.each([true, false])(
  "in a new form, a new row and a reset, what throws is said once, and the form works (errorHandler: %s)",
  async (hasHandler) => {
    const handler = vi.fn();
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const loggedOf = (call: unknown[]) => /field "(.*)" threw/.exec(String(call[0]))?.[1];
    const handledOf = (call: unknown[]) =>
      /^@ui.form.fn.value of the field "(.*)"/.exec(String(call[2]))?.[1];
    // The defaults of `createAsFormDef` are made outside of any app.
    const { def, formData } = createAsFormDef(ThrowingOrder);
    expect(log.mock.calls.splice(0).map(loggedOf)).toEqual(["boss"]);
    const data = formData as { value: Record<string, any> };
    expect(data.value).toEqual({ title: "0 LINES", label: "0 lines", count: 0, lines: [] });

    const told = () =>
      hasHandler
        ? handler.mock.calls.splice(0).map(handledOf)
        : log.mock.calls.splice(0).map(loggedOf);
    const root = document.createElement("div");
    let form: any;
    const app = createApp({
      render: () =>
        h(AsForm, {
          ref: (instance: unknown) => void (form = instance),
          def,
          formData: data,
          types: createDefaultTypes(),
          trackChanges: true,
          defaultOpenSections: true,
        }),
    });
    if (hasHandler) app.config.errorHandler = handler;
    app.mount(root);
    await flushPromises();
    const shown = (label: string) =>
      fieldOf(new DOMWrapper(root) as never, label).find("input").element.value;
    expect(shown("Title")).toBe("0 LINES");
    expect(told()).toEqual(["about"]);
    expect(form.isDirty).toBe(false);

    root.querySelector<HTMLElement>(".as-array-add-btn")!.click();
    await flushPromises();
    expect(data.value).toMatchObject({
      title: "1 LINES",
      count: 1,
      lines: [{ product: "", code: "lines.0.code of 1" }],
    });
    expect(data.value.lines[0]).not.toHaveProperty("shelf");
    expect(told()).toEqual(["lines.0.shelf"]);

    await form.reset();
    await flushPromises();
    expect(data.value).toEqual({ title: "0 LINES", label: "0 lines", count: 0, lines: [] });
    expect(form.isDirty).toBe(false);
    expect(told()).toEqual(["boss", "about"]);
    expect(hasHandler ? log : handler).not.toHaveBeenCalled();
    app.unmount();
  },
);

// WHY: a label, a `hidden` or a rule that threw stopped the list of the errors for all fields. The
// handler is one the app installs once the form is there, such as an error tracker that loads later.
it("the banner and the sections have the errors of now while functions throw", async () => {
  const handler = vi.fn();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const def = createFormDef(FailingForm);
  const value = {
    name: "",
    code: "a",
    rated: "y",
    box: { city: "" },
    place: { town: "a" },
  };
  const data = reactive({ value });
  const fails = shallowRef<Record<string, boolean>>({});
  const root = document.createElement("div");
  let form: any;
  const app = createApp({
    render: () =>
      h(AsForm, {
        ref: (instance: unknown) => void (form = instance),
        def,
        formData: data,
        formContext: { fails: fails.value },
        types: createDefaultTypes(),
      }),
  });
  app.mount(root);
  form.submit();
  await flushPromises();
  const page = new DOMWrapper(root) as never;
  const lines = () =>
    [...root.querySelectorAll(".as-form-error-list li")].map((line) => line.textContent!.trim());
  expect(lines()).toEqual(["Name of : Name is missing", "City: City is missing"]);
  app.config.errorHandler = handler;

  fails.value = { label: true, hidden: true };
  Object.assign(data.value, { code: "", box: { city: "Bonn" } });
  await flushPromises();
  expect(lines()).toEqual(["name: Name is missing", "Code: Code is missing"]);

  fails.value = { rule: true };
  Object.assign(data.value, { code: "a", box: { city: "" }, place: { town: "" } });
  await flushPromises();
  expect(lines()).toEqual(["Name of : Name is missing", "City: City is missing"]);
  const place = () => sectionOf(page, "Place");
  expect(place().text()).toContain("Town is missing");
  (place().element as HTMLDetailsElement).open = false;
  await place().trigger("toggle");
  expect(place().find(".as-collapsible-error-badge").text()).toBe("1");

  const said = handler.mock.calls.map((call) => String(call[2]));
  for (const name of [
    '@ui.form.fn.label of the field "name"',
    '@ui.form.fn.hidden of the field "code"',
    'validation of the field "rated"',
  ]) {
    expect(said.filter((one) => one.includes(name))).toHaveLength(1);
  }
  expect(log).not.toHaveBeenCalled();
  app.unmount();
});
