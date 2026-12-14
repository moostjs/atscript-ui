import { afterEach, describe, expect, it } from "vitest";
import type { TAtscriptAnnotatedType } from "@atscript/typescript/utils";
import { flushPromises, mount, type VueWrapper } from "@vue/test-utils";
import { defineComponent, h, ref } from "vue";
import { useAsBusyFocus } from "../composables/focus-after-toggle";
import { OutOfTabOrder, mountForm, objectType, stringProp, threeFields } from "./helpers";

// A busy form is `inert`, which drops its focused element's focus to `<body>`.
// When the busy phase ends and nothing else holds focus, focus goes back to that
// element, else to the first field control (an invalid one first). Focus that
// was outside the form, or nowhere, is never moved into it. happy-dom applies
// no inert focus fixup, so each test drops focus itself (`dropFocus`).

const mounted: VueWrapper[] = [];
afterEach(() => {
  for (const wrapper of mounted.splice(0)) wrapper.unmount();
  document.body.innerHTML = "";
});

/** The browser's inert focus fixup: the focused element loses focus to `<body>`. */
function dropFocus(): void {
  const el = document.activeElement as HTMLButtonElement | null;
  if (!el || el === document.body) return;
  // happy-dom ignores `blur()` on a disabled control: lift it for the blur.
  const disabled = el.disabled;
  el.disabled = false;
  el.blur();
  if (disabled) el.disabled = true;
}

function mountBusyForm(type: TAtscriptAnnotatedType) {
  // An input in the `form.before` slot the test removes while the form is busy.
  const showTransient = ref(true);
  const { wrapper } = mountForm(type, {
    components: { "out-of-tab-order": OutOfTabOrder },
    attachTo: document.body,
    slot: () => (showTransient.value ? [h("input", { name: "transient" })] : []),
  });
  mounted.push(wrapper);
  return {
    wrapper,
    showTransient,
    input: (name: string) => wrapper.find<HTMLInputElement>(`input[name="${name}"]`).element,
    /** `loading` on, and the focus the browser's inert fixup takes away dropped. */
    busy: async () => {
      await wrapper.setProps({ loading: true });
      dropFocus();
    },
    idle: async (errors?: Record<string, string>) => {
      await wrapper.setProps({ loading: false, ...(errors ? { errors } : {}) });
      await flushPromises();
    },
  };
}

function outsideInput(): HTMLInputElement {
  const outside = document.createElement("input");
  document.body.appendChild(outside);
  return outside;
}

describe("a busy round-trip keeps keyboard focus in the form", () => {
  it("focus on a field's input when loading starts: the same input has focus when loading ends", async () => {
    const { wrapper, input, busy, idle } = mountBusyForm(threeFields());
    const second = input("second");
    second.focus();

    await busy();
    expect(wrapper.find("form").attributes("inert")).toBeDefined();
    expect(document.activeElement).toBe(document.body);

    await idle({ second: "Taken" });

    expect(wrapper.find("form").attributes("inert")).toBeUndefined();
    expect(document.activeElement).toBe(second);
  });

  it("a focused submit button, disabled while loading: it has focus again once re-enabled", async () => {
    const { wrapper, busy, idle } = mountBusyForm(threeFields());
    const button = wrapper.find<HTMLButtonElement>(".as-submit-btn").element;
    button.focus();

    await busy();
    expect(button.disabled).toBe(true);
    expect(document.activeElement).toBe(document.body);

    await idle();

    expect(button.disabled).toBe(false);
    expect(document.activeElement).toBe(button);
  });

  it("focus moved outside the form while loading stays there", async () => {
    const { input, busy, idle } = mountBusyForm(threeFields());
    input("second").focus();
    await busy();
    const outside = outsideInput();
    outside.focus();

    await idle();

    expect(document.activeElement).toBe(outside);
  });

  it("focus outside the form, or nowhere, when loading starts: focus is not moved into the form", async () => {
    const { busy, idle } = mountBusyForm(threeFields());
    const outside = outsideInput();
    outside.focus();
    await busy(); // the user leaves the outside input meanwhile
    await idle();
    expect(document.activeElement).toBe(document.body);

    await busy();
    await idle();
    expect(document.activeElement).toBe(document.body);
  });

  it("the focused element is gone when loading ends: focus goes to the first invalid field control", async () => {
    const { input, showTransient, busy, idle } = mountBusyForm(threeFields());
    input("transient").focus();
    await busy();
    showTransient.value = false;

    await idle({ third: "Taken" });

    expect(document.querySelector('input[name="transient"]')).toBeNull();
    expect(input("third").getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(input("third"));
  });

  it("the focused element is gone and no field is invalid: the first field control that takes focus, disabled, read-only and tabindex=-1 skipped", async () => {
    const { input, showTransient, busy, idle } = mountBusyForm(
      objectType({
        shown: stringProp({ "meta.readonly": true }),
        locked: stringProp({ "ui.form.disabled": true }),
        skipped: stringProp({ "ui.form.component": "out-of-tab-order" }),
        second: stringProp(),
      }),
    );
    input("transient").focus();
    await busy();
    showTransient.value = false;

    await idle();

    expect(input("shown").readOnly).toBe(true);
    expect(input("locked").disabled).toBe(true);
    expect(document.activeElement).toBe(input("second"));
  });
});

describe("useAsBusyFocus — a custom root", () => {
  it("a root that sets `inert` itself keeps focus the same way", async () => {
    const loading = ref(false);
    const Custom = defineComponent({
      setup() {
        const root = ref<HTMLElement>();
        useAsBusyFocus(
          () => root.value,
          () => loading.value,
        );
        return () =>
          h("form", { ref: root, inert: loading.value || undefined }, [
            h("input", { name: "first" }),
            h("input", { name: "second" }),
          ]);
      },
    });
    const wrapper = mount(Custom, { attachTo: document.body });
    mounted.push(wrapper);
    const second = wrapper.find<HTMLInputElement>('input[name="second"]').element;
    second.focus();

    loading.value = true;
    await flushPromises();
    expect(wrapper.find("form").attributes("inert")).toBeDefined();
    dropFocus();
    loading.value = false;
    await flushPromises();

    expect(document.activeElement).toBe(second);
  });
});
