import { describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { defineComponent, h, ref } from "vue";
import { useAsField } from "../composables/use-as-field";
import { useAsState, type UseAsStateReturn } from "../composables/use-as-state";

const field = (rules?: (() => string)[]) =>
  useAsField({ getValue: () => "", setValue: () => {}, path: () => "field", rules });

describe("useAsField", () => {
  it("is registered with the form while mounted", () => {
    let form!: UseAsStateReturn;
    const Child = defineComponent({
      setup() {
        field([() => "err"]);
        return () => null;
      },
    });
    const Root = defineComponent({
      setup() {
        form = useAsState({ formData: ref({ value: {} }) });
        return () => h(Child);
      },
    });
    const wrapper = mount(Root);
    expect(form.registeredPaths.value).toEqual(new Set(["field"]));
    expect(form.submit()).toEqual([{ path: "field", message: "err" }]);
    wrapper.unmount();
    expect(form.registeredPaths.value.size).toBe(0);
    expect(form.submit()).toBe(true);
  });

  // WHY: it read the form's keys without a default — outside a form Vue warned
  // `injection "Symbol(…)" not found` for each in development.
  it("outside a form: no Vue warning", () => {
    const warnHandler = vi.fn();
    const Standalone = defineComponent({
      setup() {
        field();
        return () => null;
      },
    });
    mount(Standalone, { global: { config: { warnHandler } } });
    expect(warnHandler).not.toHaveBeenCalled();
  });
});
