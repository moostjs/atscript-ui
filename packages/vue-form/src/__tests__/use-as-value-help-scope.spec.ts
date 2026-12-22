import {
  createFormDef,
  getMetaEntry,
  resetDefaultClientFactory,
  resetMetaCache,
  setDefaultClientFactory,
  setMetaCacheMaxEntries,
  setUiLocale,
  setValueHelpCacheTtl,
  type FormObjectFieldDef,
} from "@atscript/ui";
import { installDynamicResolver } from "@atscript/ui-fns";
import { enableAutoUnmount, flushPromises, mount } from "@vue/test-utils";
import {
  defineComponent,
  effectScope,
  h,
  markRaw,
  nextTick,
  reactive,
  ref,
  type EffectScope,
} from "vue";
import { afterEach, describe, expect, it, vi } from "vitest";
import AsForm from "../components/as-form.vue";
import { createDefaultTypes } from "../composables/create-default-types";
import { CLIENT_FACTORY_KEY, useAsValueHelp } from "../composables/use-as-value-help";
import { provideAsLocale } from "../composables/use-as-locale";
import { objectType, stringProp } from "./helpers";

const str = { kind: "", designType: "string", tags: [] };
const DICT_META = {
  searchable: false,
  primaryKeys: ["attribute", "value"],
  fields: { attribute: {}, value: {}, label: {} },
  type: {
    $v: 2,
    metadata: {},
    type: {
      kind: "object",
      tags: [],
      propsPatterns: [],
      props: {
        attribute: { metadata: { "meta.id": true }, type: str },
        value: { metadata: { "meta.id": true }, type: str },
        label: { metadata: { "ui.dict.label": true }, type: str },
      },
    },
  },
};

afterEach(() => {
  setMetaCacheMaxEntries();
  setValueHelpCacheTtl(5000);
  resetMetaCache();
  resetDefaultClientFactory();
});
// Unmounted before the caches reset (after hooks run last-registered first): a mounted
// view re-reads its texts when they are dropped.
enableAutoUnmount(afterEach);

describe("useAsValueHelp outside a component", () => {
  function setup(scope?: EffectScope) {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const query = vi.fn(async () => []);
    setDefaultClientFactory(
      () => ({ meta: async () => DICT_META, query, invalidateMeta: () => {} }) as never,
    );
    setMetaCacheMaxEntries(1);
    const create = () =>
      useAsValueHelp({
        info: { url: "/values", targetField: "value" },
        model: { value: undefined },
        onBlur: () => {},
      });
    const vh = scope ? scope.run(create)! : create();
    /** Whether the cache still has the dictionary once others need its place. */
    const cached = () => {
      const entry = getMetaEntry("/values");
      getMetaEntry("/a");
      getMetaEntry("/b");
      return getMetaEntry("/values") === entry;
    };
    return { vh, cached, query };
  }
  afterEach(() => {
    setUiLocale(undefined);
    vi.restoreAllMocks();
  });

  it("asks no rows before kickoff(), and does not hold the dictionary", async () => {
    const { vh, cached, query } = setup();
    await flushPromises();
    setUiLocale("de");
    await flushPromises();
    expect(query).not.toHaveBeenCalled();
    expect(cached()).toBe(false);
    await vh.kickoff();
    await flushPromises();
    expect(query).toHaveBeenCalledOnce();
    expect(cached()).toBe(false);
  });

  it("in an effect scope: asks no rows before kickoff(), holds the dictionary until it stops", async () => {
    const scope = effectScope();
    const { vh, cached, query } = setup(scope);
    await flushPromises();
    expect(query).not.toHaveBeenCalled();
    expect(cached()).toBe(true);
    await vh.kickoff();
    await flushPromises();
    expect(query).toHaveBeenCalledOnce();
    scope.stop();
    expect(cached()).toBe(false);
  });
});

describe("useAsValueHelp — @ui.valueHelp scope", () => {
  it("applies the static filter and commits the `value` field, not the composite key head", async () => {
    const query = vi.fn().mockResolvedValue([{ attribute: "color", value: "blue", label: "Blue" }]);
    setDefaultClientFactory(
      () => ({ meta: () => Promise.resolve(DICT_META), query, invalidateMeta: () => {} }) as never,
    );

    const model = { value: undefined as unknown };
    const filter = { attribute: { $eq: "color" } };
    let vh!: ReturnType<typeof useAsValueHelp>;
    const C = defineComponent({
      setup() {
        vh = useAsValueHelp({
          info: { url: "/attribute-values", targetField: "value", filter: filter as never },
          model,
          onBlur: () => {},
        });
        return () => h("span");
      },
    });
    const wrapper = mount(C);
    await flushPromises();

    // first search (no text): the static scope is the whole filter
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0]![0]).toMatchObject({ filter });

    // typed search: scope AND'd with the `$or`; exact match on `value`
    const searchText = ref("bl");
    vh.searchText.value = searchText.value;
    await new Promise((r) => setTimeout(r, 400));
    await flushPromises();
    const typed = query.mock.calls.at(-1)![0] as {
      filter: { $and: [unknown, { $or: unknown[] }] };
    };
    expect(typed.filter.$and[0]).toEqual(filter);
    expect(typed.filter.$and[1].$or).toContainEqual({ value: "bl" });
    expect(typed.filter.$and[1].$or).not.toContainEqual({ attribute: "bl" });

    vh.selectItem({ attribute: "color", value: "blue", label: "Blue" });
    expect(model.value).toBe("blue");
    wrapper.unmount();
  });

  it("keeps the picker's meta entry (and injected client) cached while mounted", async () => {
    setMetaCacheMaxEntries(1);
    const query = vi.fn().mockResolvedValue([]);
    const injected = vi.fn(
      () => ({ meta: () => Promise.resolve(DICT_META), query, invalidateMeta: () => {} }) as never,
    );
    const other = () =>
      ({ meta: () => Promise.resolve(DICT_META), query, invalidateMeta: () => {} }) as never;
    setDefaultClientFactory(other);

    let vh!: ReturnType<typeof useAsValueHelp>;
    const C = defineComponent({
      setup() {
        vh = useAsValueHelp({
          info: { url: "/dict", targetField: "value" },
          model: { value: undefined },
          onBlur: () => {},
        });
        return () => h("span");
      },
    });
    const wrapper = mount(C, { global: { provide: { [CLIENT_FACTORY_KEY as symbol]: injected } } });
    const held = getMetaEntry("/dict");
    getMetaEntry("/a");
    getMetaEntry("/b");
    // `kickoff` resolves through the cache: still the entry built by the injected factory.
    await vh.kickoff();
    expect(vh.status.value).toBe("ready");
    expect(getMetaEntry("/dict")).toBe(held);
    expect(injected).toHaveBeenCalledTimes(1);

    wrapper.unmount();
    getMetaEntry("/c");
    expect(getMetaEntry("/dict")).not.toBe(held);
  });

  // Why: the picker used to keep the client of the locale it mounted in, and a
  // resolve started after a switch created a second entry with the DEFAULT
  // factory — losing the form's `clientFactory` (auth, transport) and asking
  // `/meta` again for nothing.
  it("follows a locale switch without a remount through the form's factory", async () => {
    const queriedIn: (string | undefined)[] = [];
    const injected = vi.fn((_url: string, opts?: { locale?: string }) => ({
      meta: () => Promise.resolve(DICT_META),
      query: vi.fn(async () => {
        queriedIn.push(opts?.locale);
        return [];
      }),
      invalidateMeta: () => {},
    })) as never;
    const fallback = vi.fn(() => {
      throw new Error("the default factory must not be used");
    });
    setDefaultClientFactory(fallback as never);

    const locale = ref("de");
    let vh!: ReturnType<typeof useAsValueHelp>;
    const Field = defineComponent({
      setup() {
        vh = useAsValueHelp({
          info: { url: "/dict", targetField: "value" },
          model: { value: undefined },
          onBlur: () => {},
        });
        return () => h("span");
      },
    });
    const wrapper = mount(
      defineComponent({
        setup() {
          provideAsLocale(() => locale.value);
          return () => h(Field);
        },
      }),
      { global: { provide: { [CLIENT_FACTORY_KEY as symbol]: injected } } },
    );
    await flushPromises();
    expect(vh.status.value).toBe("ready");
    expect(queriedIn).toEqual(["de"]);

    locale.value = "en";
    await nextTick();
    await flushPromises();
    // the resolve restarted in `en` and re-ran the search with its client
    expect(queriedIn).toEqual(["de", "en"]);
    expect((injected as unknown as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[1])).toEqual([
      { locale: "de" },
      { locale: "en" },
    ]);
    expect(fallback).not.toHaveBeenCalled();
    wrapper.unmount();
  });

  // Why: the browser-global locale (`setUiLocale`) is not reactive, so a picker
  // of an app without `provideAsLocale` kept asking in the old locale.
  it("follows a setUiLocale switch without a remount", async () => {
    const asked: (string | undefined)[] = [];
    setDefaultClientFactory(((url: string, opts?: { locale?: string }) => ({
      meta: () => Promise.resolve(DICT_META),
      query: vi.fn(async () => {
        if (url === "/dict-global") asked.push(opts?.locale);
        return [];
      }),
      invalidateMeta: () => {},
    })) as never);
    setUiLocale("de");
    try {
      const wrapper = mount(
        defineComponent({
          setup() {
            useAsValueHelp({
              info: { url: "/dict-global", targetField: "value" },
              model: { value: undefined },
              onBlur: () => {},
            });
            return () => h("span");
          },
        }),
      );
      await flushPromises();
      setUiLocale("en");
      await flushPromises();
      expect(asked).toEqual(["de", "en"]);
      wrapper.unmount();
    } finally {
      setUiLocale(undefined);
    }
  });

  // Why: a search of the previous text (or locale) answering after the next
  // one overwrote its results.
  it("a superseded search never overwrites the newer one's results", async () => {
    const pending: ((rows: unknown[]) => void)[] = [];
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(DICT_META),
          query: () => new Promise((resolve) => pending.push(resolve)),
          invalidateMeta: () => {},
        }) as never,
    );
    let vh!: ReturnType<typeof useAsValueHelp>;
    const wrapper = mount(
      defineComponent({
        setup() {
          vh = useAsValueHelp({
            info: { url: "/dict2", targetField: "value" },
            model: { value: undefined },
            onBlur: () => {},
          });
          return () => h("span");
        },
      }),
    );
    await flushPromises();
    vh.searchText.value = "bl";
    await new Promise((r) => setTimeout(r, 400));
    await flushPromises();
    expect(pending).toHaveLength(2);
    pending[1]!([{ attribute: "color", value: "blue", label: "Blue" }]);
    await flushPromises();
    pending[0]!([{ attribute: "x", value: "stale", label: "Stale" }]);
    await flushPromises();
    expect(vh.results.value.map((r) => r.value)).toEqual(["blue"]);
    expect(vh.searching.value).toBe(false);
    wrapper.unmount();
  });

  // Why: a search still in flight when the picker was cleared (or the locale
  // switched) landed afterwards and refilled the cleared results. Since
  // 0.1.177 a cleared picker lists every match again (its search text is
  // empty), so the late rows of the old text must not replace that list.
  it("a search in flight when the picker is cleared never lands", async () => {
    setValueHelpCacheTtl(0);
    const pending: ((rows: unknown[]) => void)[] = [];
    setDefaultClientFactory(
      () =>
        ({
          meta: () => Promise.resolve(DICT_META),
          query: () => new Promise((resolve) => pending.push(resolve)),
          invalidateMeta: () => {},
        }) as never,
    );
    const model = { value: "blue" as unknown };
    let vh!: ReturnType<typeof useAsValueHelp>;
    const wrapper = mount(
      defineComponent({
        setup() {
          vh = useAsValueHelp({
            info: { url: "/dict3", targetField: "value" },
            model,
            onBlur: () => {},
          });
          return () => h("span");
        },
      }),
    );
    await flushPromises();
    expect(pending).toHaveLength(1);
    pending[0]!([{ attribute: "x", value: "all", label: "All" }]);
    await flushPromises();

    vh.searchText.value = "bl";
    await new Promise((r) => setTimeout(r, 400));
    await flushPromises();
    expect(pending).toHaveLength(2);

    vh.clear();
    expect(model.value).toBeUndefined();
    expect(vh.searchText.value).toBe("");
    expect(pending).toHaveLength(3);
    pending[1]!([{ attribute: "x", value: "late", label: "Late" }]);
    await flushPromises();
    expect(vh.results.value.map((r) => r.value)).not.toContain("late");
    pending[2]!([{ attribute: "x", value: "all", label: "All" }]);
    await flushPromises();
    expect(vh.results.value.map((r) => r.value)).toEqual(["all"]);
    expect(vh.searching.value).toBe(false);
    wrapper.unmount();
  });

  // WHY: the failed text counted as searched, so the picker said "no results" until another was typed.
  it("asks again on the next open after a failed search", async () => {
    setValueHelpCacheTtl(0);
    const rows = [{ attribute: "x", value: "a", label: "A" }];
    const query = vi.fn().mockRejectedValueOnce(new Error("503")).mockResolvedValue(rows);
    setDefaultClientFactory(
      () => ({ meta: () => Promise.resolve(DICT_META), query, invalidateMeta: () => {} }) as never,
    );
    const open = ref(false);
    let vh!: ReturnType<typeof useAsValueHelp>;
    mount(
      defineComponent({
        setup() {
          vh = useAsValueHelp({
            info: { url: "/dict4", targetField: "value" },
            model: { value: undefined },
            onBlur: () => {},
            open,
          });
          return () => h("span");
        },
      }),
    );
    await flushPromises();
    expect(vh.results.value).toEqual([]);
    open.value = true;
    await flushPromises();
    expect(query).toHaveBeenCalledTimes(2);
    expect(vh.results.value).toEqual(rows);
  });
});

// WHY: hidden fields stay mounted (`v-show`), so every opened form read their dictionaries.
describe("a hidden field bound to a dictionary", () => {
  it.each(["ref", "select"])("%s: asks nothing until it shows", async (type) => {
    installDynamicResolver();
    const query = vi.fn().mockResolvedValue([]);
    const meta = vi.fn().mockResolvedValue(DICT_META);
    setDefaultClientFactory(() => ({ meta, query, invalidateMeta: () => {} }) as never);
    const off = { "ui.form.fn.hidden": "(v, data) => !!data.off" };
    const def = createFormDef(
      objectType({
        off: stringProp(),
        own: stringProp({ "ui.form.type": type, ...off }),
        box: objectType(
          { inner: stringProp({ "ui.form.type": type }) },
          { "meta.label": "Box", ...off },
        ),
      }),
    );
    const box = def.fields.find((f) => f.path === "box") as FormObjectFieldDef;
    for (const f of [def.fields.find((x) => x.path === "own")!, box.objectDef.fields[0]!]) {
      f.valueHelpInfo = { url: `/${f.path}`, targetField: "value" };
    }
    const formData = reactive({ value: { off: "yes", own: "", box: { inner: "" } } });
    mount(AsForm, {
      props: { def, formData, types: markRaw(createDefaultTypes()) },
      attachTo: document.body,
    });
    await flushPromises();
    expect(meta).not.toHaveBeenCalled();
    expect(query).not.toHaveBeenCalled();
    formData.value.off = "";
    await flushPromises();
    expect(meta).toHaveBeenCalledTimes(2);
    expect(query).toHaveBeenCalledTimes(2);
  });
});
