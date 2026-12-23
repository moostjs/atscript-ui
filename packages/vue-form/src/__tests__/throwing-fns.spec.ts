import { createFormDef } from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { DOMWrapper, flushPromises } from "@vue/test-utils";
import { expect, it, vi } from "vitest";
import { createApp, h, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { ThrowingForm } from "./fixtures/throwing-fns.as";
import { fieldOf } from "./helpers";

installDynamicResolver();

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
