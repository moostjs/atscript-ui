import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createFormDef,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  setValueHelpCacheTtl,
  type ValueHelpInfo,
} from "@atscript/ui";
import {
  defineAnnotatedType,
  deserializeAnnotatedType,
  serializeAnnotatedType,
} from "@atscript/typescript/utils";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import { nextTick, reactive } from "vue";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";

// Since 0.1.190: a value-help binding narrows its picker by values of the form
// (`hostFilter`), a pick fills other fields (`fill`), and the × clears what the last
// pick filled while the field still holds it — never a field the binding reads.

const str = { kind: "", designType: "string", tags: [] };
const CITY_META = {
  searchable: false,
  primaryKeys: ["code"],
  fields: { code: {}, name: {}, country: {}, region: {} },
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
        country: { metadata: {}, type: str },
        region: { metadata: {}, type: str },
      },
    },
  },
};
const CITIES = [
  { code: "BER", name: "Berlin", country: "DE", region: "east" },
  { code: "BON", name: "Bonn", country: "DE", region: "west" },
  { code: "LYO", name: "Lyon", country: "FR", region: "south" },
];

const CITY: ValueHelpInfo = {
  url: "/cities",
  targetField: "code",
  hostFilter: [{ target: "country", local: "country" }],
  fill: [
    { local: "cityName", target: "name" },
    { local: "country", target: "country" },
    { local: "region", target: "region" },
  ],
};
const OFFICE: ValueHelpInfo = {
  url: "/offices",
  targetField: "code",
  fill: [{ local: "officeName", target: "name" }],
};

type Exposed = { isDirty: boolean; getPatch: () => Record<string, unknown> };

afterEach(() => {
  resetMetaCache();
  resetDefaultClientFactory();
  setValueHelpCacheTtl(5000);
  document.body.innerHTML = "";
});
// Unmounted before the caches reset (after hooks run last-registered first): a mounted
// view re-reads its texts when they are dropped.
enableAutoUnmount(afterEach);

async function mountFillForm(initialValue: Record<string, unknown>, opts: { edit?: boolean } = {}) {
  // no shared results: every search is asked
  setValueHelpCacheTtl(-1);
  const rows = async (req: { filter?: Record<string, unknown> }) => {
    const country = (req.filter as { country?: string } | undefined)?.country;
    return CITIES.filter((c) => !country || c.country === country);
  };
  // the city picker's searches; the office picker asks its own client
  const query = vi.fn(rows);
  setDefaultClientFactory(
    (url) =>
      ({
        meta: () => Promise.resolve(CITY_META),
        query: url === "/cities" ? query : rows,
        invalidateMeta: () => {},
      }) as never,
  );
  const { RefFillForm } = await import("./fixtures/ref-fill-forms.as");
  const def = createFormDef(RefFillForm, { mode: opts.edit ? "edit" : "create" });
  def.fields.find((f) => f.path === "city")!.valueHelpInfo = CITY;
  def.fields.find((f) => f.path === "office")!.valueHelpInfo = OFFICE;
  const formData = reactive({ value: initialValue }) as { value: Record<string, unknown> };
  const wrapper = mount(AsForm as any, {
    props: { def, formData, types: createDefaultTypes(), trackChanges: true },
    attachTo: document.body,
  });
  await flushPromises();
  await nextTick();
  return { wrapper, formData, query, vm: wrapper.vm as unknown as Exposed };
}

type Wrapper = Awaited<ReturnType<typeof mountFillForm>>["wrapper"];

function fieldOf(wrapper: Wrapper, label: string) {
  const field = wrapper
    .findAll(".as-default-field")
    .find((f) => f.find(".as-field-label").text() === label);
  if (!field) throw new Error(`no field labelled ${label}`);
  return field;
}

async function pick(wrapper: Wrapper, label: string, text: string) {
  const input = fieldOf(wrapper, label).find<HTMLInputElement>(".as-ref-input");
  await input.trigger("focus");
  await flushPromises();
  const item = wrapper.findAll(".as-ref-item").find((i) => i.text().includes(text));
  if (!item) throw new Error(`no item ${text}`);
  await item.trigger("pointerup");
  await item.trigger("click");
  await flushPromises();
  await nextTick();
}

/** The picker's last search — the reads of a code's text by key (`$in`, since 0.1.207) aside. */
const lastFilter = (query: ReturnType<typeof vi.fn>) =>
  query.mock.calls
    .map(([req]) => req as { filter?: Record<string, unknown> })
    .findLast((req) => !Object.values(req.filter ?? {}).some((v) => v && typeof v === "object"))!
    .filter;

describe("AsRef — host values narrow the picker (since 0.1.190)", () => {
  it("searches with the host value; an empty host field leaves the condition out", async () => {
    const { query, formData } = await mountFillForm({ country: "FR" });
    expect(lastFilter(query)).toEqual({ country: "FR" });

    formData.value.country = "";
    await flushPromises();
    // closed list: the next open searches again, without the condition
    expect(lastFilter(query)).toEqual({ country: "FR" });
  });

  it("a host change searches again on the next open, also for unchanged text", async () => {
    const { wrapper, query, formData } = await mountFillForm({ country: "FR" });
    formData.value.country = "DE";
    await flushPromises();
    const before = query.mock.calls.length;
    await fieldOf(wrapper, "City").find(".as-ref-input").trigger("focus");
    await flushPromises();
    expect(query.mock.calls.length).toBe(before + 1);
    expect(lastFilter(query)).toEqual({ country: "DE" });
    expect(wrapper.findAll(".as-ref-item").map((i) => i.text())).toEqual([
      expect.stringContaining("Berlin"),
      expect.stringContaining("Bonn"),
    ]);
    // while open, a host change searches at once
    formData.value.country = undefined;
    await flushPromises();
    expect(lastFilter(query)).toBeUndefined();
  });
});

// WHY: Chromium makes a scrolling box a tab stop, so Tab from the input landed on the open list,
// which stayed open.
it("the list's scrolling box is out of the tab order", async () => {
  const { wrapper } = await mountFillForm({});
  await fieldOf(wrapper, "City").find(".as-ref-input").trigger("focus");
  await flushPromises();
  expect(wrapper.find(".as-ref-viewport").attributes("tabindex")).toBe("-1");
});

describe("AsRef — a pick fills, × clears what it filled (since 0.1.190)", () => {
  it("a pick commits the value and writes the fills as tracked edits", async () => {
    const { wrapper, formData, vm } = await mountFillForm({});
    await pick(wrapper, "City", "Lyon");
    expect(formData.value).toMatchObject({
      city: "LYO",
      cityName: "Lyon",
      country: "FR",
      region: "south",
    });
    expect(vm.getPatch()).toEqual({
      city: "LYO",
      cityName: "Lyon",
      country: "FR",
      region: "south",
    });
    // each write is a committed edit, and the pick commits the field itself (`onBlur`): one
    // `change` each, none twice
    const changes = (wrapper.emitted("change") ?? []).map((e) => [e[0], e[1], e[2]]);
    expect(changes).toEqual([
      ["update", "cityName", "Lyon"],
      ["update", "country", "FR"],
      ["update", "region", "south"],
      ["update", "city", "LYO"],
    ]);
  });

  it("× clears the fills that still hold what the pick wrote — never the host field", async () => {
    const { wrapper, formData } = await mountFillForm({});
    await pick(wrapper, "City", "Lyon");
    // the user edits one filled field: it is theirs now
    formData.value.region = "centre";
    await nextTick();

    await fieldOf(wrapper, "City").find(".as-ref-clear").trigger("click");
    await nextTick();
    // a required string key holds "" once cleared
    expect(formData.value.city).toBe("");
    expect(formData.value.cityName).toBeUndefined();
    expect(formData.value.region).toBe("centre");
    // `country` scopes the picker (and was filled): a clear keeps it
    expect(formData.value.country).toBe("FR");
  });

  // WHY: on an edit form a cleared fill holds null, so a whole-record update clears it too (since 0.1.205).
  it("× on an edit form clears the fills to null", async () => {
    const { wrapper, formData } = await mountFillForm({}, { edit: true });
    await pick(wrapper, "City", "Lyon");
    await fieldOf(wrapper, "City").find(".as-ref-clear").trigger("click");
    await nextTick();
    expect(formData.value.cityName).toBeNull();
    expect(formData.value.region).toBeNull();
    expect(formData.value.country).toBe("FR");
  });

  it("a loaded record's values are not cleared: only a pick's writes are", async () => {
    const { wrapper, formData } = await mountFillForm({
      city: "BER",
      cityName: "Berlin",
      region: "east",
    });
    await fieldOf(wrapper, "City").find(".as-ref-clear").trigger("click");
    await nextTick();
    expect(formData.value.city).toBe("");
    expect(formData.value).toMatchObject({ cityName: "Berlin", region: "east" });
  });

  it("another binding's fills are not cleared, and a filled field does not cascade", async () => {
    const { wrapper, formData } = await mountFillForm({});
    await pick(wrapper, "Office", "Bonn");
    expect(formData.value).toMatchObject({ office: "BON", officeName: "Bonn" });
    await pick(wrapper, "City", "Berlin");
    await fieldOf(wrapper, "City").find(".as-ref-clear").trigger("click");
    await nextTick();
    expect(formData.value).toMatchObject({ office: "BON", officeName: "Bonn" });
    expect(formData.value.cityName).toBeUndefined();
  });
});

describe("AsRef — a field of a namespace object (since 0.1.190)", () => {
  it("reads its host value and writes its fill next to it, not in the form's root", async () => {
    setValueHelpCacheTtl(-1);
    const query = vi.fn(async (req: { filter?: Record<string, unknown> }) => {
      const country = (req.filter as { country?: string } | undefined)?.country;
      return CITIES.filter((c) => !country || c.country === country);
    });
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(CITY_META),
          query,
          invalidateMeta: () => {},
        }) as never,
    );
    const { ShipmentForm } = await import("./fixtures/ref-fill-forms.as");
    const def = createFormDef(ShipmentForm);
    const formData = reactive({ value: { country: "FR", shipping: { country: "DE" } } }) as {
      value: Record<string, any>;
    };
    const wrapper = mount(AsForm as any, {
      props: { def, formData, types: createDefaultTypes() },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    expect(lastFilter(query)).toEqual({ country: "DE" });

    await pick(wrapper as unknown as Wrapper, "Shipping city", "Bonn");
    expect(formData.value.shipping).toEqual({ country: "DE", city: "BON", cityName: "Bonn" });
    expect(formData.value.cityName).toBeUndefined();
  });
});

describe("a pick fills from the row picked, also where values repeat (since 0.1.190)", () => {
  // keyed by country + code: two cities share the code "SP"
  const props = CITY_META.type.type.props;
  const KEYED_META = {
    ...CITY_META,
    primaryKeys: ["country", "code"],
    type: {
      ...CITY_META.type,
      type: {
        ...CITY_META.type.type,
        props: { ...props, country: { ...props.country, metadata: { "meta.id": true } } },
      },
    },
  };
  const SPLIT = [
    { code: "SP", name: "Seville", country: "ES", region: "south" },
    { code: "SP", name: "Spoleto", country: "IT", region: "centre" },
  ];

  it("the combobox writes the clicked row's fields", async () => {
    setValueHelpCacheTtl(-1);
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(KEYED_META),
          query: async () => SPLIT,
          invalidateMeta: () => {},
        }) as never,
    );
    const { RefFillForm } = await import("./fixtures/ref-fill-forms.as");
    const def = createFormDef(RefFillForm);
    def.fields.find((f) => f.path === "city")!.valueHelpInfo = CITY;
    def.fields.find((f) => f.path === "office")!.valueHelpInfo = OFFICE;
    const formData = reactive({ value: {} }) as { value: Record<string, unknown> };
    const wrapper = mount(AsForm as any, {
      props: { def, formData, types: createDefaultTypes() },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    await pick(wrapper as unknown as Wrapper, "City", "Spoleto");
    expect(formData.value).toMatchObject({
      city: "SP",
      cityName: "Spoleto",
      country: "IT",
      region: "centre",
    });
    // both rows are listed, each under its own key: the dictionary's primary key, not the
    // committed value both rows hold
    await fieldOf(wrapper as unknown as Wrapper, "City")
      .find(".as-ref-input")
      .trigger("focus");
    await flushPromises();
    expect(wrapper.findAll(".as-ref-item").map((i) => i.text())).toEqual([
      expect.stringContaining("Seville"),
      expect.stringContaining("Spoleto"),
    ]);
    const keys = wrapper
      .findAllComponents({ name: "ComboboxItem" })
      .map((item) => item.vm.$.vnode.key);
    expect(keys).toEqual(["SP\u0000ES", "SP\u0000IT"]);
  });

  it("another row of the value the field holds is a pick too; the list marks the row picked", async () => {
    setValueHelpCacheTtl(-1);
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(KEYED_META),
          query: async () => SPLIT,
          invalidateMeta: () => {},
        }) as never,
    );
    const { RefFillForm } = await import("./fixtures/ref-fill-forms.as");
    const def = createFormDef(RefFillForm);
    // no host reference: a reopened list is the same search, not a new one
    const { hostFilter: _, ...fillOnly } = CITY;
    def.fields.find((f) => f.path === "city")!.valueHelpInfo = fillOnly;
    def.fields.find((f) => f.path === "office")!.valueHelpInfo = OFFICE;
    const formData = reactive({ value: {} }) as { value: Record<string, unknown> };
    const wrapper = mount(AsForm as any, {
      props: { def, formData, types: createDefaultTypes() },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    const w = wrapper as unknown as Wrapper;
    await pick(w, "City", "Seville");
    expect(formData.value).toMatchObject({ city: "SP", cityName: "Seville", country: "ES" });
    // reopened, the list marks the row picked, not every row holding "SP"
    const input = fieldOf(w, "City").find(".as-ref-input");
    await input.trigger("focus");
    await flushPromises();
    const checked = () =>
      wrapper.findAll(".as-ref-item[data-state='checked']").map((i) => i.text());
    expect(checked()).toEqual([expect.stringContaining("Seville")]);
    // the same committed value from another row, by keyboard: that row's fields are written
    await input.trigger("keydown", { key: "ArrowDown" });
    expect(wrapper.find(".as-ref-item[data-highlighted]").text()).toContain("Spoleto");
    await input.trigger("keydown", { key: "Enter" });
    await flushPromises();
    await nextTick();
    expect(formData.value).toMatchObject({
      city: "SP",
      cityName: "Spoleto",
      country: "IT",
      region: "centre",
    });
    await input.trigger("focus");
    await flushPromises();
    expect(checked()).toEqual([expect.stringContaining("Spoleto")]);
  });
});

describe("a pick fills a read-only text (since 0.1.191)", () => {
  async function mountReadonly(hide?: string) {
    setValueHelpCacheTtl(-1);
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(CITY_META),
          query: async () => CITIES,
          invalidateMeta: () => {},
        }) as never,
    );
    const { ReadonlyTextForm } = await import("./fixtures/ref-fill-forms.as");
    let type = ReadonlyTextForm as Parameters<typeof createFormDef>[0];
    if (hide) {
      // the served type without the field: a permission layer projected it out
      const wire = JSON.parse(JSON.stringify(serializeAnnotatedType(type, { refDepth: 0.5 })));
      delete wire.type.props[hide];
      type = deserializeAnnotatedType(wire);
    }
    const def = createFormDef(type);
    const formData = reactive({ value: {} }) as { value: Record<string, unknown> };
    const wrapper = mount(AsForm as any, {
      props: { def, formData, types: createDefaultTypes(), trackChanges: true },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    return { wrapper, formData, vm: wrapper.vm as unknown as Exposed };
  }

  it("writes the text; the field shows it, the code shows with it, the patch sends it", async () => {
    const { wrapper, formData, vm } = await mountReadonly();
    const w = wrapper as unknown as Wrapper;
    await pick(w, "City", "Lyon");
    expect(formData.value).toEqual({ city: "LYO", cityName: "Lyon", cityCountry: "FR" });
    // a changed read-only field is sent like any value the app sets
    expect(vm.getPatch()).toEqual({ city: "LYO", cityName: "Lyon", cityCountry: "FR" });
    // the read-only field shows the text; it stays read-only
    const text = fieldOf(w, "City name").find<HTMLInputElement>("input");
    expect(text.element.value).toBe("Lyon");
    expect(text.element.readOnly).toBe(true);
    // `@ui.valueLabel`: leaving the field shows the code with the picked text
    const input = fieldOf(w, "City").find<HTMLInputElement>(".as-ref-input");
    await input.trigger("blur");
    await flushPromises();
    await new Promise((r) => setTimeout(r, 5));
    expect(input.element.value).toBe("Lyon (LYO)");
  });

  it("a fill target the served type leaves out is skipped: no key in the data or the patch", async () => {
    const { wrapper, formData, vm } = await mountReadonly("cityCountry");
    await pick(wrapper as unknown as Wrapper, "City", "Lyon");
    expect(formData.value).toEqual({ city: "LYO", cityName: "Lyon" });
    expect(vm.getPatch()).toEqual({ city: "LYO", cityName: "Lyon" });
  });
});

describe("AsRef — typing a search, the field's native value (since 0.1.191)", () => {
  // A dictionary without full-text search: the typed text is a `^text` regex on its fields.
  async function mountSearching(initial: Record<string, unknown>, meta: unknown, rows: Row[]) {
    setValueHelpCacheTtl(-1);
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(meta),
          query: async (req: { filter?: unknown }) => {
            const typed = /\^([A-Za-z0-9]+)\//.exec(JSON.stringify(req.filter ?? {}))?.[1];
            if (!typed) return rows;
            const p = typed.toLowerCase();
            return rows.filter((r) =>
              [r.code, r.name].some((v) => String(v).toLowerCase().startsWith(p)),
            );
          },
          invalidateMeta: () => {},
        }) as never,
    );
    const { RefFillForm } = await import("./fixtures/ref-fill-forms.as");
    const def = createFormDef(RefFillForm);
    const { hostFilter: _, ...fillOnly } = CITY;
    def.fields.find((f) => f.path === "city")!.valueHelpInfo = fillOnly;
    def.fields.find((f) => f.path === "office")!.valueHelpInfo = OFFICE;
    const formData = reactive({ value: initial }) as { value: Record<string, unknown> };
    const wrapper = mount(AsForm as any, {
      props: { def, formData, types: createDefaultTypes() },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    return { wrapper: wrapper as unknown as Wrapper, formData };
  }
  type Row = Record<string, unknown>;

  async function typeInto(input: ReturnType<Wrapper["find"]>, text: string) {
    (input.element as HTMLInputElement).value = text;
    await input.trigger("input");
    // past the search debounce
    await new Promise((r) => setTimeout(r, 350));
    await flushPromises();
    await nextTick();
  }

  it("the typed text stays while the results leave out the stored row", async () => {
    const { wrapper } = await mountSearching(
      { city: "BER", cityName: "Berlin" },
      CITY_META,
      CITIES,
    );
    const input = fieldOf(wrapper, "City").find<HTMLInputElement>(".as-ref-input");
    await input.trigger("focus");
    await flushPromises();
    await typeInto(input, "Bo");
    expect(wrapper.findAll(".as-ref-item").map((i) => i.text())).toEqual([
      expect.stringContaining("Bonn"),
    ]);
    expect(input.element.value).toBe("Bo");
    await typeInto(input, "Bon");
    expect(input.element.value).toBe("Bon");
  });

  it("a typed search cleared at once (before the next search) stays empty", async () => {
    const { wrapper } = await mountSearching(
      { city: "BER", cityName: "Berlin" },
      CITY_META,
      CITIES,
    );
    const input = fieldOf(wrapper, "City").find<HTMLInputElement>(".as-ref-input");
    await input.trigger("focus");
    await flushPromises();
    await typeInto(input, "Bo");
    // select-all + Delete: the results are still Bonn's
    input.element.value = "";
    await input.trigger("input");
    await flushPromises();
    await nextTick();
    expect(input.element.value).toBe("");
    // and once the cleared search has listed every row again
    await new Promise((r) => setTimeout(r, 350));
    await flushPromises();
    await nextTick();
    expect(input.element.value).toBe("");
  });

  it("the hidden native input carries the field's value, not the row's key", async () => {
    const props = CITY_META.type.type.props;
    const keyed = {
      ...CITY_META,
      primaryKeys: ["country", "code"],
      type: {
        ...CITY_META.type,
        type: {
          ...CITY_META.type.type,
          props: { ...props, country: { ...props.country, metadata: { "meta.id": true } } },
        },
      },
    };
    const split = [
      { code: "SP", name: "Seville", country: "ES", region: "south" },
      { code: "SP", name: "Spoleto", country: "IT", region: "centre" },
    ];
    const native = (w: Wrapper) =>
      fieldOf(w, "City").find<HTMLInputElement>("input[type='hidden'][name='city']").element.value;
    // a stored value, the list never opened
    const stored = await mountSearching({ city: "SP", cityName: "Spoleto" }, keyed, split);
    expect(native(stored.wrapper)).toBe("SP");
    stored.wrapper.unmount();
    // a pick of a row keyed by country + code
    const { wrapper } = await mountSearching({}, keyed, split);
    await pick(wrapper, "City", "Spoleto");
    expect(native(wrapper)).toBe("SP");
  });

  it("a disabled reference is left out of the native form data, as other controls are", async () => {
    setValueHelpCacheTtl(-1);
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(CITY_META),
          query: async () => CITIES,
          invalidateMeta: () => {},
        }) as never,
    );
    const ref = (disabled: boolean) => {
      const t = defineAnnotatedType()
        .designType("string")
        .annotate("ui.form.type" as never, "ref" as never);
      if (disabled) t.annotate("ui.form.disabled" as never, true as never);
      return t.$type;
    };
    const form = defineAnnotatedType("object")
      .prop("city", ref(false))
      .prop("home", ref(true)).$type;
    const def = createFormDef(form);
    for (const f of def.fields) f.valueHelpInfo = { url: "/cities", targetField: "code" };
    const wrapper = mount(AsForm as any, {
      props: {
        def,
        formData: reactive({ value: { city: "BER", home: "LYO" } }),
        types: createDefaultTypes(),
      },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    const data = new FormData(wrapper.find("form").element as HTMLFormElement);
    expect(data.get("city")).toBe("BER");
    expect(data.has("home")).toBe(false);
  });
});

describe("AsRef — key members listed as columns tell rows apart (since 0.1.191)", () => {
  it("each item shows them next to its key; other columns stay in the dialog", async () => {
    setValueHelpCacheTtl(-1);
    const str = { kind: "", designType: "string", tags: [] };
    const meta = {
      searchable: false,
      primaryKeys: ["country", "code"],
      fields: { country: {}, code: {}, name: {}, region: {} },
      type: {
        $v: 2,
        metadata: {},
        type: {
          kind: "object",
          tags: [],
          propsPatterns: [],
          props: {
            country: { metadata: { "meta.id": true }, type: str },
            code: { metadata: { "meta.id": true }, type: str },
            name: { metadata: { "ui.dict.label": true }, type: str },
            region: { metadata: {}, type: str },
          },
        },
      },
    };
    const rows = [
      { country: "DE", code: "7", name: "Central", region: "north" },
      { country: "FR", code: "7", name: "Central", region: "south" },
    ];
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(meta),
          query: async () => rows,
          invalidateMeta: () => {},
        }) as never,
    );
    const { RefFillForm } = await import("./fixtures/ref-fill-forms.as");
    const def = createFormDef(RefFillForm);
    def.fields.find((f) => f.path === "city")!.valueHelpInfo = {
      url: "/warehouses",
      targetField: "code",
      columns: ["code", "country", "name", "region"],
      fill: [{ local: "region", target: "region" }],
    };
    def.fields.find((f) => f.path === "office")!.valueHelpInfo = OFFICE;
    const formData = reactive({ value: {} }) as { value: Record<string, unknown> };
    const wrapper = mount(AsForm as any, {
      props: { def, formData, types: createDefaultTypes() },
      attachTo: document.body,
    });
    await flushPromises();
    await nextTick();
    await fieldOf(wrapper as unknown as Wrapper, "City")
      .find(".as-ref-input")
      .trigger("focus");
    await flushPromises();
    // the committed `code` with the other key member; `name` and `region` are no key members
    expect(wrapper.findAll(".as-ref-item-id").map((i) => i.text())).toEqual(["7 · DE", "7 · FR"]);
    await pick(wrapper as unknown as Wrapper, "City", "FR");
    expect(formData.value).toMatchObject({ city: "7", region: "south" });
  });
});

const checkedItems = (w: Wrapper) =>
  w.findAll(".as-ref-item[data-state='checked']").map((i) => i.text());

describe("AsRef — the list marks the field's row when its rows arrive (since 0.1.191)", () => {
  it("a list opened before the first rows land marks the stored value's row", async () => {
    setValueHelpCacheTtl(-1);
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(CITY_META),
          // a slow first read: the field is focused before it answers
          query: () => new Promise((r) => setTimeout(() => r(CITIES), 150)),
          invalidateMeta: () => {},
        }) as never,
    );
    const { RefFillForm } = await import("./fixtures/ref-fill-forms.as");
    const def = createFormDef(RefFillForm);
    def.fields.find((f) => f.path === "city")!.valueHelpInfo = {
      url: "/cities",
      targetField: "code",
    };
    def.fields.find((f) => f.path === "office")!.valueHelpInfo = OFFICE;
    const wrapper = mount(AsForm as any, {
      props: { def, formData: reactive({ value: { city: "BER" } }), types: createDefaultTypes() },
      attachTo: document.body,
    }) as unknown as Wrapper;
    await flushPromises();
    await nextTick();
    await fieldOf(wrapper, "City").find(".as-ref-input").trigger("focus");
    await new Promise((r) => setTimeout(r, 200));
    await flushPromises();
    await nextTick();
    expect(checkedItems(wrapper)).toEqual([expect.stringContaining("Berlin")]);
  });

  it("a host value changed while the list was closed: the search at open marks the row", async () => {
    const { wrapper, formData } = await mountFillForm({ country: "FR", city: "BER" });
    // France lists Lyon only; Germany, searched at the next open, lists Berlin
    formData.value.country = "DE";
    await flushPromises();
    await nextTick();
    await fieldOf(wrapper, "City").find(".as-ref-input").trigger("focus");
    await flushPromises();
    await nextTick();
    expect(checkedItems(wrapper)).toEqual([expect.stringContaining("Berlin")]);
  });
});
