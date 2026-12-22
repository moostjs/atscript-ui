import { defineAnnotatedType } from "@atscript/typescript/utils";
import { createFormDef } from "@atscript/ui";
import { enableAutoUnmount, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, reactive } from "vue";
import { afterEach, describe, expect, it } from "vitest";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { provideAsLocale } from "../composables/use-as-locale";
import { readNumberText } from "../composables/_typed-number";
import { numberProp, objectType } from "./helpers";

// The number inputs read what the `input` event left in them: a soft keyboard sends `keydown`
// 229 with no character, a predicted word several characters at once. The same paths with
// real keys, IME composition and the clipboard were checked in Chromium.

enableAutoUnmount(afterEach);

function decimalProp(meta: Record<string, unknown> = {}) {
  const t = defineAnnotatedType().designType("decimal");
  for (const [k, v] of Object.entries(meta)) t.annotate(k as keyof AtscriptMetadata, v as never);
  return t.$type;
}

function mountField(prop: ReturnType<typeof decimalProp>, value: unknown, locale = "en-US") {
  const formData = reactive({ value: { a: value } });
  const Host = defineComponent({
    setup() {
      provideAsLocale(() => locale);
      const def = createFormDef(objectType({ a: prop }));
      return () => h(AsForm, { def, formData, types: createDefaultTypes() });
    },
  });
  const w = mount(Host, { attachTo: document.body });
  const el = (cls: string) => w.find<HTMLInputElement>(cls).element;
  return { w, formData, el, value: () => formData.value.a };
}

/** Text typed into the input that has focus, each part in one `input` event, no usable key. */
async function type(...parts: string[]) {
  for (const data of parts) {
    const el = document.activeElement as HTMLInputElement;
    const [start, end] = [el.selectionStart ?? 0, el.selectionEnd ?? 0];
    el.value = el.value.slice(0, start) + data + el.value.slice(end);
    el.setSelectionRange(start + data.length, start + data.length);
    el.dispatchEvent(new InputEvent("input", { data, inputType: "insertText", bubbles: true }));
    await nextTick();
    await nextTick();
  }
}

async function focus(el: HTMLInputElement, caret?: number) {
  el.focus();
  await nextTick();
  if (caret === undefined) el.select();
  else el.setSelectionRange(caret, caret);
}

function press(key: string, init: KeyboardEventInit = {}) {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  document.activeElement!.dispatchEvent(e);
  return e.defaultPrevented;
}

const INT = ".as-decimal-integer";
const DEC = ".as-decimal-decimal";
const NUM = ".as-number-input";
const kg = { "ui.form.suffix": "kg" };

describe("a decimal typed on a soft keyboard", () => {
  it.each([
    ["en-US", "13.75", "13.75"],
    ["en-US", "13,75", "13.75"],
    ["de-DE", "13.75", "13.75"],
    ["de-DE", "13,75", "13.75"],
    ["en-US", "-13.75", "-13.75"],
    ["en-US", ".5", "12.50"],
  ])("%s, character by character: %s", async (locale, text, stored) => {
    const f = mountField(decimalProp(), "12.60", locale);
    await focus(f.el(INT));
    await type(...text);
    expect(f.value()).toBe(stored);
  });

  it("a separator in the middle of the digits starts the decimals there", async () => {
    const f = mountField(decimalProp(), "1360.00");
    await focus(f.el(INT), 2);
    await type(".");
    expect(f.value()).toBe("13.60");
    expect(document.activeElement).toBe(f.el(DEC));
  });

  it.each([
    ["en-US", "13.75", "13.75"],
    ["en-US", "1,234.56", "1234.56"],
    ["en-US", "1,234", "1234.00"],
    ["de-DE", "1.234", "1234.00"],
    ["de-DE", "1.234,56", "1234.56"],
    ["en-US", "1.2.3", "12.60"],
    ["en-US", "12-34", "12.60"],
  ])("%s, inserted at once: %s", async (locale, text, stored) => {
    for (const half of [INT, DEC]) {
      const f = mountField(decimalProp(), "12.60", locale);
      await focus(f.el(half));
      await type(text);
      expect(f.value()).toBe(stored);
      f.w.unmount();
    }
  });

  it("the decimals: a digit overwrites the next one, one past the last is ignored", async () => {
    const f = mountField(decimalProp(), "12.60");
    await focus(f.el(DEC), 0);
    await type("7", "5", "9", ".");
    expect(f.value()).toBe("12.75");
  });

  it("without decimals (scale 0) what follows a separator stays out of the value", async () => {
    const prop = decimalProp({ "db.column.precision": { precision: 10, scale: 0 } });
    const f = mountField(prop, "12");
    await focus(f.el(INT));
    await type(..."13.75");
    expect(f.value()).toBe("13");
    expect(f.el(INT).value).toBe("13.75");
    f.el(INT).blur();
    await nextTick();
    expect(f.el(INT).value).toBe("13");
  });

  // WHY: "1,234" typed by hand was stored as "1".
  it("without decimals (scale 0) a text typed by hand reads as when pasted", async () => {
    const prop = decimalProp({ "db.column.precision": { precision: 10, scale: 0 } });
    for (const [locale, text, stored] of [
      ["en-US", "1,234", "1234"],
      ["en-US", "1,234,567", "1234567"],
      ["en-US", "-1,234.50", "-1234"],
      ["de-DE", "1.234", "1234"],
      ["de-DE", "13.75", "13"],
    ] as const) {
      const f = mountField(prop, "12", locale);
      await focus(f.el(INT));
      await type(...text);
      expect([f.el(INT).value, f.value()]).toEqual([text, stored]);
      f.el(INT).setSelectionRange(text.length, text.length);
      await type("x");
      expect(f.el(INT).value).toBe(text);
      f.w.unmount();
    }
  });

  it("an amount pasted with the field's own unit", async () => {
    for (const half of [INT, DEC]) {
      const f = mountField(decimalProp({ "ui.form.suffix": "kg" }), "12.60");
      await focus(f.el(half));
      await type("13.75 kg");
      expect(f.value()).toBe("13.75");
      f.w.unmount();
    }
  });

  it("text being composed is read when the composition ends", async () => {
    const f = mountField(decimalProp(), "12.60");
    const el = f.el(INT);
    await focus(el);
    for (const value of ["1", "13", "13.", "13.75"]) {
      el.value = value;
      el.dispatchEvent(new InputEvent("input", { data: value, isComposing: true, bubbles: true }));
      await nextTick();
      expect(el.value).toBe(value);
    }
    expect(f.value()).toBe("12.60");
    el.dispatchEvent(new CompositionEvent("compositionend", { data: "13.75", bubbles: true }));
    expect(f.value()).toBe("13.75");
  });
});

describe("the sign of a decimal", () => {
  it("typed before the first digit it waits for it", async () => {
    const f = mountField(decimalProp(), "");
    await focus(f.el(INT));
    expect(press("-")).toBe(true);
    await nextTick();
    expect(f.value()).toBe("");
    expect(f.el(INT).value).toBe("-");
    f.el(INT).setSelectionRange(1, 1);
    await type("5");
    expect(f.value()).toBe("-5.00");
  });

  it("is dropped on blur when no digit came", async () => {
    const f = mountField(decimalProp(), "");
    await focus(f.el(INT));
    press("-");
    f.el(INT).blur();
    await nextTick();
    expect(f.el(INT).value).toBe("");
  });

  // WHY: Cmd/Ctrl + "-" is the browser's zoom out.
  it("is not touched by a shortcut", async () => {
    const f = mountField(decimalProp(), "12.50");
    await focus(f.el(INT));
    expect(press("-", { metaKey: true })).toBe(false);
    expect(press("-", { ctrlKey: true })).toBe(false);
    expect(f.value()).toBe("12.50");
    press("-");
    expect(f.value()).toBe("-12.50");
  });
});

describe("the number input with a suffix", () => {
  async function edit(el: HTMLInputElement, value: string) {
    el.value = value;
    el.dispatchEvent(new InputEvent("input", { inputType: "deleteContentBackward" }));
    await nextTick();
  }

  // WHY: "10." was shown as "10" again, and the next digit made it 107.
  it("keeps the text as typed while focused", async () => {
    const f = mountField(numberProp(kg), 10.5);
    const el = f.el(NUM);
    await focus(el);
    await edit(el, "10.");
    expect([el.value, f.value()]).toEqual(["10.", 10]);
    el.setSelectionRange(3, 3);
    await type("7");
    expect(f.value()).toBe(10.7);
    await edit(el, "1.0");
    expect(el.value).toBe("1.0");
    el.blur();
    await nextTick();
    expect(el.value).toBe("1");
  });

  it("shows a value set from outside while focused", async () => {
    const f = mountField(numberProp(kg), 10.5);
    await focus(f.el(NUM));
    await edit(f.el(NUM), "10.");
    f.formData.value.a = 42;
    await nextTick();
    expect(f.el(NUM).value).toBe("42");
  });

  // WHY: "1,234" typed by hand was stored as 1.234, while the same text pasted was 1234.
  it.each([
    ["en-US", "1,2", 1.2, "1.2"],
    ["en-US", "1,23", 1.23, "1.23"],
    ["en-US", "1,234", 1234, "1234"],
    ["en-US", "1,234.5", 1234.5, "1234.5"],
    ["en-US", "1,234,567", 1234567, "1234567"],
    ["en-US", "13,75", 13.75, "13.75"],
    ["de-DE", "1.234", 1234, "1234"],
    ["de-DE", "1.234,50", 1234.5, "1234,5"],
    ["de-DE", "13.75", 13.75, "13,75"],
    ["de-DE", "1,750", 1.75, "1,75"],
  ])("%s: typed by hand, %s reads as when pasted", async (locale, text, stored, shown) => {
    for (const parts of [[...text], [text]]) {
      const f = mountField(numberProp(kg), 3, locale);
      const el = f.el(NUM);
      await focus(el);
      await type(...parts);
      expect([el.value, f.value()]).toEqual([text, stored]);
      el.blur();
      await nextTick();
      expect(el.value).toBe(shown);
      f.w.unmount();
    }
  });

  it("keeps a text that is no number (yet) and the value it had", async () => {
    const f = mountField(numberProp(kg), 3);
    const el = f.el(NUM);
    await focus(el);
    await type(..."1,234,");
    expect([el.value, f.value()]).toEqual(["1,234,", 1234]);
    await type(..."56");
    expect([el.value, f.value()]).toEqual(["1,234,56", 1234]);
    await type("7");
    expect(f.value()).toBe(1234567);
    await edit(el, "1,234,56");
    expect([el.value, f.value()]).toEqual(["1,234,56", 1234567]);
    // a letter is part of no number
    await type("k");
    expect(el.value).toBe("1,234,56");
  });

  it("reads a pasted text with the field's own prefix or suffix, no other word", async () => {
    for (const [meta, text, stored] of [
      [kg, "12.5 kg", 12.5],
      [{ "ui.form.suffix": "%" }, "12.5%", 12.5],
      [{ "ui.form.suffix": "%" }, "-12.5 %", -12.5],
      [{ "ui.form.prefix": "zł" }, "zł 1,234.5", 1234.5],
      [{ "ui.form.prefix": "$" }, "-$1,234.5", -1234.5],
      [kg, "12.5 lb", 3],
      [kg, "12.5%", 3],
      [kg, "5k", 3],
    ] as const) {
      const f = mountField(numberProp(meta), 3);
      await focus(f.el(NUM));
      await type(text);
      expect([text, f.value()]).toEqual([text, stored]);
      f.w.unmount();
    }
  });

  it("a minus typed over the value empties it until a digit comes", async () => {
    const f = mountField(numberProp(kg), 10);
    await focus(f.el(NUM));
    await type("-");
    expect(f.value()).toBeNull();
    expect(f.el(NUM).value).toBe("-");
    await type("5");
    expect(f.value()).toBe(-5);
  });
});

describe("a read-only number", () => {
  it("is not changed by keys or a paste", async () => {
    const ro = { "meta.readonly": true };
    const f = mountField(decimalProp(ro), "12.50");
    for (const half of [INT, DEC]) {
      await focus(f.el(half), 0);
      press("-");
      press("9");
      const paste = new Event("paste", { bubbles: true, cancelable: true });
      Object.assign(paste, { clipboardData: { getData: () => "99.99" } });
      f.el(half).dispatchEvent(paste);
    }
    expect(f.value()).toBe("12.50");

    const n = mountField(numberProp({ ...kg, ...ro }), 5);
    await focus(n.el(NUM));
    press("ArrowUp");
    expect(n.value()).toBe(5);
  });
});

describe("readNumberText", () => {
  const en = { decimal: ".", group: "," };
  const read = (text: string, separators = en) => {
    const n = readNumberText(text, separators);
    return n && `${n.sign}${n.integer}${n.decimal === undefined ? "" : `.${n.decimal}`}`;
  };

  it("reads the locale's format, and a foreign one that has only one reading", () => {
    expect(read("1,234,567.8")).toBe("1234567.8");
    expect(read("12,34,567.8")).toBe("1234567.8");
    expect(read("1.234.567,8")).toBe("1234567.8");
    expect(read("1234,567")).toBe("1234.567");
    expect(read("1,234")).toBe("1234");
    expect(read("1,234", { decimal: ",", group: "." })).toBe("1.234");
    expect(read("1 234,5", { decimal: ",", group: "\u202f" })).toBe("1234.5");
    expect(read("1\u2019234.50", { decimal: ".", group: "\u2019" })).toBe("1234.50");
    expect(read("\u22125")).toBe("-5");
    expect(read("$ 13.75")).toBe("13.75");
    expect(read("EUR 13.75")).toBe("13.75");
    expect(read("")).toBe("");
  });

  it("refuses what it would have to guess", () => {
    for (const text of [
      "1.2.3",
      "1,23,4.5",
      "12-34",
      "5k",
      "1e5",
      "Rs.500",
      "abc",
      "1.234,567.8",
    ]) {
      expect(read(text)).toBeNull();
    }
  });
});
