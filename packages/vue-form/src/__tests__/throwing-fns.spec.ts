import { createFormDef } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { DOMWrapper, flushPromises } from "@vue/test-utils";
import { afterEach, expect, it, vi } from "vitest";
import { createApp, h, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { createAsFormDef } from "../index";
import { ThrowingForm, ThrowingOrder } from "./fixtures/throwing-fns.as";
import { fieldOf } from "./helpers";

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
