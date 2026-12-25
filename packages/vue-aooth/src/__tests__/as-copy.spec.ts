import { mount } from "@vue/test-utils";
import { nextTick } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TAsComponentProps } from "@atscript/vue-form";
import AsCopy from "../components/as-copy.vue";

// AsCopy's props, as its `defineProps` declares them.
type CopyProps = TAsComponentProps<string | undefined> & {
  copiedLabel?: string;
  copyLabel?: string;
  multiline?: boolean;
};

function baseProps(overrides: Partial<CopyProps> = {}): CopyProps {
  // Read-only display field: `model.value` is the string the user copies.
  // Same prop surface as sibling wf defaults so tests stay homogeneous.
  return {
    onBlur: () => {},
    model: { value: "magic-token-abc123" as string | undefined },
    type: "copy",
    path: "magicLink",
    inputId: "copy-input",
    errorId: "copy-input-err",
    descId: "copy-input-desc",
    displayText: () => "",
    ...overrides,
  };
}

let writeText: ReturnType<typeof vi.fn>;

beforeEach(() => {
  writeText = vi.fn(async () => {});
  Object.defineProperty(navigator, "clipboard", {
    configurable: true,
    value: { writeText },
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("AsCopy", () => {
  it("renders the value in the input", () => {
    // WHY: the input IS the value display surface. If the readonly
    // input doesn't reflect `model.value`, the user can't even fall
    // back to manual selection when clipboard fails.
    const wrapper = mount(AsCopy, {
      props: baseProps({ model: { value: "hello" } }),
    });
    const input = wrapper.find<HTMLInputElement>("input.as-copy-input");
    expect(input.element.value).toBe("hello");
    expect(input.attributes("readonly")).toBeDefined();
  });

  it("the focus selects the text, and the first click keeps it", () => {
    // WHY: Safari dropped the selection at the click that brought the focus.
    const wrapper = mount(AsCopy, {
      props: baseProps({ model: { value: "hello" } }),
      attachTo: document.body,
    });
    const input = wrapper.find<HTMLInputElement>("input.as-copy-input").element;
    input.focus();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 5]);
    const click = new MouseEvent("mouseup", { bubbles: true, cancelable: true });
    input.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    wrapper.unmount();
  });

  it("clicking the button calls clipboard.writeText with the value", async () => {
    // WHY: the whole point of the component is the one-click copy.
    // If we don't pipe the value to the clipboard API, the user is
    // stuck doing manual select+copy on every magic link.
    const wrapper = mount(AsCopy, {
      props: baseProps({ model: { value: "secret-token" } }),
    });
    await wrapper.find("button.as-copy-btn").trigger("click");
    expect(writeText).toHaveBeenCalledWith("secret-token");
  });

  it("swaps to the Copied label + check icon after a successful copy", async () => {
    // WHY: the visual feedback IS the confirmation that the copy
    // succeeded — without it, users re-click and lose confidence.
    const wrapper = mount(AsCopy, {
      props: baseProps(),
    });
    await wrapper.find("button.as-copy-btn").trigger("click");
    await nextTick();
    await nextTick();
    const label = wrapper.find(".as-copy-label");
    expect(label.text()).toBe("Copied");
    expect(wrapper.find(".as-copy-icon").classes()).toContain("i-as-check-circle");
  });

  it("reverts back to Copy after the 1500 ms timer", async () => {
    // WHY: the label has to revert so a second copy attempt reads as
    // a new action. A stuck "Copied" hides whether the second click
    // actually fired.
    vi.useFakeTimers();
    const wrapper = mount(AsCopy, {
      props: baseProps(),
    });
    await wrapper.find("button.as-copy-btn").trigger("click");
    // flush the writeText microtask before advancing timers
    await vi.advanceTimersByTimeAsync(0);
    expect(wrapper.find(".as-copy-label").text()).toBe("Copied");
    await vi.advanceTimersByTimeAsync(1500);
    expect(wrapper.find(".as-copy-label").text()).toBe("Copy");
    expect(wrapper.find(".as-copy-icon").classes()).toContain("i-as-copy");
  });

  it("disables the button when value is empty", () => {
    // WHY: copying an empty string is a no-op that still flashes the
    // success label — a clear lie. The disabled state prevents the
    // misleading affordance entirely.
    const wrapper = mount(AsCopy, {
      props: baseProps({ model: { value: "" } }),
    });
    const btn = wrapper.find<HTMLButtonElement>("button.as-copy-btn");
    expect(btn.element.disabled).toBe(true);
  });

  it("renders props.value (phantom path) when model.value is undefined", async () => {
    // WHY: the canonical use-case is a phantom field driven by
    // `@ui.form.fn.value` — AsField writes the resolved value to
    // `props.value`, leaving `model.value` undefined. If we ever
    // regress to reading model first, the wf-demo flow goes blank.
    const wrapper = mount(AsCopy, {
      props: baseProps({
        model: { value: undefined },
        value: "phantom-magic-link",
      }),
    });
    const input = wrapper.find<HTMLInputElement>("input.as-copy-input");
    expect(input.element.value).toBe("phantom-magic-link");
    await wrapper.find("button.as-copy-btn").trigger("click");
    expect(writeText).toHaveBeenCalledWith("phantom-magic-link");
  });
});

describe("AsCopy with multiline", () => {
  const CODES = "7K2M-QX4T-9B0R-HZ5E\n3WPD-8NVC-J6YA-1TGK\nX4RF-20MS-KQ7B-VE9H";
  const lines = (props: Partial<CopyProps> = {}) =>
    mount(AsCopy, {
      props: baseProps({
        model: { value: undefined },
        value: CODES,
        label: "Recovery codes",
        multiline: true,
        ...props,
      }),
    });

  it("shows the text line by line, and copies it as it is", async () => {
    // WHY: an input drops line breaks, so ten codes read as one.
    const wrapper = lines();
    expect(wrapper.find("pre").element.textContent).toBe(CODES);
    expect(wrapper.find("input").exists()).toBe(false);
    await wrapper.find("button.as-copy-btn").trigger("click");
    expect(writeText).toHaveBeenCalledWith(CODES);
    await nextTick();
    expect(wrapper.find(".as-copy-label").text()).toBe("Copied");
  });

  it("a screen reader finds it by the field's label and description", () => {
    const wrapper = lines({ description: "Each works once", ariaDescribedBy: "copy-input-desc" });
    const text = wrapper.find("pre");
    const named = (attribute: string) => wrapper.find(`#${text.attributes(attribute)}`).text();
    expect(text.attributes("role")).toBe("group");
    expect(named("aria-labelledby")).toBe("Recovery codes");
    expect(named("aria-describedby")).toBe("Each works once");
    // A `<label>` names a control only, and there is none.
    expect(wrapper.find("label").exists()).toBe(false);
  });

  it("a field without a label points at none", () => {
    const wrapper = lines({ label: undefined });
    expect(wrapper.find("pre").attributes("aria-labelledby")).toBeUndefined();
    expect(wrapper.find(".as-field-header-row").exists()).toBe(false);
  });

  it("without a text there is nothing to copy; a refused copy says so", async () => {
    const empty = lines({ value: "" }).find<HTMLButtonElement>("button.as-copy-btn");
    expect(empty.element.disabled).toBe(true);
    writeText.mockRejectedValue(new Error("no"));
    const wrapper = lines();
    await wrapper.find("button.as-copy-btn").trigger("click");
    await nextTick();
    expect(wrapper.find("[role=alert]").text()).toMatch(/copy/i);
  });

  it("without it the one line is as it was", () => {
    const wrapper = lines({ multiline: undefined, value: "abc" });
    const row = wrapper.find(".as-copy-row").element;
    expect(row.firstElementChild!.matches("input.as-copy-input[type=text][readonly]")).toBe(true);
    expect(wrapper.find("label").attributes("for")).toBe("copy-input");
    expect(wrapper.find("pre, .as-copy-block").exists()).toBe(false);
  });
});

describe("AsCopy — UI texts", () => {
  it("labels and the error come from the app's texts; explicit props win", async () => {
    const { defineComponent, h } = await import("vue");
    const { provideAsLocale } = await import("@atscript/vue-form");
    const de: Record<string, string> = {
      UI_AOOTH_COPY: "Kopieren",
      UI_AOOTH_COPY_FAILED: "Fehler",
    };
    const under = (props: CopyProps) =>
      mount(
        defineComponent({
          setup() {
            provideAsLocale(
              () => "de",
              (id) => de[id],
            );
            return () => h(AsCopy, props);
          },
        }),
      );
    const base = baseProps();
    expect(under(base).find(".as-copy-label").text()).toBe("Kopieren");
    expect(
      under({ ...base, copyLabel: "Take" })
        .find(".as-copy-label")
        .text(),
    ).toBe("Take");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: undefined });
    const failing = under(base);
    await failing.find("button.as-copy-btn").trigger("click");
    expect(failing.text()).toContain("Fehler");
  });
});

it("its own props are no attributes of its root", () => {
  const wrapper = mount(AsCopy, {
    props: baseProps({ copyLabel: "Take it", copiedLabel: "Taken", multiline: true }),
  });
  const root = wrapper.find(".as-default-field").element;
  expect(root.getAttributeNames()).toEqual(["class"]);
});
