// A code bound to a dictionary (`@db.rel.FK` / `@ui.valueHelp`) shows the dictionary's label
// (since 0.1.207): the form's one rule (`TFormState.displayText`), which `AsField` hands to
// every control as `displayText` — read only where a control shows the text — and a custom
// control or a form slot reads through the form context.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  createFormDef,
  type FormDef,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  setValueHelpCacheTtl,
} from "@atscript/ui";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import type { TAsComponentProps } from "../components/types";
import { createDefaultTypes } from "../composables/create-default-types";
import { useAsData, type UseAsDataReturn } from "../composables/use-as-data";

const str = { kind: "", designType: "string", tags: [] };
const CITY_META = {
  searchable: false,
  primaryKeys: ["code"],
  fields: { code: {}, name: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: {
        code: { metadata: { "meta.id": true }, type: str },
        name: { metadata: { "ui.dict.label": true }, type: str },
      },
    },
  },
};
/** The same dictionary without `@ui.dict.label`: `name` is only the text of its rows. */
const UNLABELLED_META = {
  ...CITY_META,
  type: {
    ...CITY_META.type,
    type: {
      ...CITY_META.type.type,
      props: { ...CITY_META.type.type.props, name: { metadata: {}, type: str } },
    },
  },
};
const CITIES = [
  { code: "BER", name: "Berlin" },
  { code: "LYO", name: "Lyon" },
];

type Query = { filter?: { code?: { $in?: string[] } }; controls: { $select: string[] } };
/** By-key reads of texts (`$in`). */
let lookups: string[][];
/** Every other read (picker searches, dropdown options). */
let searches: number;
let metaGate: Promise<unknown>;
/** The dictionary's `/meta`. */
let cityMeta: unknown;

beforeEach(() => {
  lookups = [];
  searches = 0;
  metaGate = Promise.resolve();
  cityMeta = CITY_META;
  setValueHelpCacheTtl(-1);
  setDefaultClientFactory(
    () =>
      ({
        meta: () => metaGate.then(() => cityMeta),
        query: async (q: Query) => {
          const wanted = q.filter?.code?.$in;
          if (wanted) lookups.push(wanted);
          else searches++;
          return CITIES.filter((c) => !wanted || wanted.includes(c.code));
        },
        invalidateMeta: () => {},
      }) as never,
  );
});

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  setValueHelpCacheTtl(5000);
});
// Unmounted before the caches reset (after hooks run last-registered first): a mounted
// view re-reads its texts when they are dropped.
enableAutoUnmount(afterEach);

/** A custom control: its text is the `displayText` prop AsField hands every control. */
const CodeText = defineComponent({
  inheritAttrs: false,
  props: {
    model: { type: Object, required: true },
    field: { type: Object, required: true },
    displayText: { type: Function, required: true },
  },
  setup(props: Pick<TAsComponentProps, "model" | "field" | "displayText">) {
    // the same text through the form context, for a control that renders a field itself
    const data = useAsData();
    return () =>
      h("output", { class: "code-text" }, [
        h("b", props.displayText()),
        h("i", data.displayText(props.field!, props.model.value)),
      ]);
  },
});

async function settle() {
  for (let i = 0; i < 4; i++) {
    await flushPromises();
    await new Promise((r) => setTimeout(r, 0));
  }
  await nextTick();
}

async function mountForm(
  value: Record<string, unknown>,
  slots: (def: FormDef) => Record<string, unknown> = () => ({}),
) {
  const { DictLabelForm } = await import("./fixtures/ref-fill-forms.as");
  const def = createFormDef(DictLabelForm);
  for (const f of def.fields) f.valueHelpInfo = { url: "/cities", targetField: "code" };
  const formData = reactive({ value }) as { value: Record<string, unknown> };
  const wrapper = mount(AsForm as any, {
    props: { def, formData, types: createDefaultTypes(), components: { "code-text": CodeText } },
    slots: slots(def),
    attachTo: document.body,
  });
  return { wrapper, formData };
}

type Wrapper = Awaited<ReturnType<typeof mountForm>>["wrapper"];

function fieldOf(wrapper: Wrapper, label: string) {
  const field = wrapper
    .findAll(".as-default-field")
    .find((f) => f.find(".as-field-label").text() === label);
  if (!field) throw new Error(`no field labelled ${label}`);
  return field;
}
const inputOf = (wrapper: Wrapper, label: string) =>
  fieldOf(wrapper, label).find<HTMLInputElement>("input");

describe("a field bound to a labelled dictionary (since 0.1.207)", () => {
  it("a read-only field shows the code, then the code with its label", async () => {
    let release!: () => void;
    metaGate = new Promise<void>((resolve) => (release = resolve));
    const { wrapper } = await mountForm({ origin: "BER" });
    await settle();
    expect(inputOf(wrapper, "Origin").element.value).toBe("BER");
    release();
    await settle();
    expect(inputOf(wrapper, "Origin").element.value).toBe("Berlin (BER)");
  });

  it("the reference field shows the label while not focused; a pick's row brings its text", async () => {
    const { wrapper, formData } = await mountForm({ city: "BER" });
    await settle();
    const input = inputOf(wrapper, "City");
    expect(input.element.value).toBe("Berlin (BER)");

    await input.trigger("focus");
    await settle();
    expect(input.element.value).toBe("BER");
    const item = wrapper.findAll(".as-ref-item").find((i) => i.text().includes("Lyon"))!;
    await item.trigger("pointerup");
    await item.trigger("click");
    await input.trigger("blur");
    await settle();
    expect(formData.value.city).toBe("LYO");
    expect(input.element.value).toBe("Lyon (LYO)");
    // the picker's rows filled the cache: only the loaded code was read by key
    expect(lookups).toEqual([["BER"]]);
  });

  it("a custom control gets displayText; so do the form context and a form slot", async () => {
    const { wrapper } = await mountForm({ picked: "LYO" }, (def) => ({
      "form.after": (props: { displayText: UseAsDataReturn["displayText"] }) =>
        h("p", { class: "slot-text" }, props.displayText(def.fields[0]!, "BER")),
    }));
    await settle();
    expect(wrapper.find(".code-text b").text()).toBe("Lyon (LYO)");
    expect(wrapper.find(".code-text i").text()).toBe("Lyon (LYO)");
    expect(wrapper.find(".slot-text").text()).toBe("Berlin (BER)");
  });

  // WHY: the focused reference field wrote its value with `v && …`: a code `0` showed empty.
  it("the focused reference field shows a 0 code", async () => {
    const { wrapper } = await mountForm({ city: 0 });
    await settle();
    const input = inputOf(wrapper, "City");
    await input.trigger("focus");
    await settle();
    expect(input.element.value).toBe("0");
  });

  // WHY: the label is read only where a control shows it — an edited input never shows it,
  // so typing a code reads nothing (it sent one lookup per keystroke).
  it("an editable input bound to a dictionary reads nothing while typing", async () => {
    const { wrapper, formData } = await mountForm({});
    await settle();
    const input = inputOf(wrapper, "Typed");
    for (const text of ["B", "BE", "BER"]) {
      await input.setValue(text);
      await settle();
    }
    expect(formData.value.typed).toBe("BER");
    expect(input.element.value).toBe("BER");
    expect(lookups).toEqual([]);
  });

  // WHY: an editable dropdown shows its options' labels: it reads its options, never its code's
  // text by key; a read-only one shows the code with its dictionary text, as a table cell does.
  it("an editable dropdown reads only its options; a read-only one shows the dictionary text", async () => {
    const { wrapper } = await mountForm({ chosen: "BER", shown: "LYO" });
    await settle();
    const select = fieldOf(wrapper, "Chosen").find<HTMLSelectElement>("select");
    expect(select.element.value).toBe("BER");
    expect(select.findAll("option").map((o) => o.text())).toContain("Berlin");
    expect(inputOf(wrapper, "Shown").element.value).toBe("Lyon (LYO)");
    expect(searches).toBeGreaterThan(0);
    expect(lookups.flat()).not.toContain("BER");
  });

  // Since 0.1.207 a code without `@ui.dict.label` on its dictionary has no text: a read-only
  // dropdown shows the bare code, as a table cell does — not its option's text.
  it("a read-only dropdown over a dictionary without a label shows the bare code", async () => {
    cityMeta = UNLABELLED_META;
    const { wrapper } = await mountForm({ chosen: "BER", shown: "BER" });
    await settle();
    // the option's text is the row's (`name`) …
    const options = fieldOf(wrapper, "Chosen")
      .findAll("option")
      .map((o) => o.text());
    expect(options).toContain("Berlin");
    // … the read-only field shows the code alone
    expect(inputOf(wrapper, "Shown").element.value).toBe("BER");
  });
});
