import type { Client } from "@atscript/db-client";
import {
  resetDefaultClientFactory,
  resetValueHelpCache,
  setDefaultClientFactory,
  type ClientFactory,
  type ValueHelpInfo,
} from "@atscript/ui";
import { defineAnnotatedType, serializeAnnotatedType } from "@atscript/typescript/utils";
import { afterEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h, nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import { useAsValueHelp } from "./use-as-value-help";

function buildAuthorMeta() {
  const author = defineAnnotatedType("object");
  author.prop("id", defineAnnotatedType().designType("number").annotate("meta.id", true).$type);
  author.prop(
    "name",
    defineAnnotatedType().designType("string").annotate("ui.dict.label", true).$type,
  );
  author.prop(
    "bio",
    defineAnnotatedType().designType("string").annotate("ui.dict.descr", true).$type,
  );
  author.annotate("db.http.path" as keyof AtscriptMetadata, "/authors" as never);

  return {
    searchable: true,
    vectorSearchable: false,
    searchIndexes: [],
    primaryKeys: ["id"],
    preferredId: ["id"],
    crud: { query: [], pages: [], one: [] },
    actions: [],
    relations: [],
    fields: {
      id: { sortable: true, filterable: true },
      name: { sortable: true, filterable: true },
      bio: { sortable: false, filterable: false },
    },
    type: serializeAnnotatedType(author.$type),
  };
}

function makeFactory(impl: { meta?: () => Promise<unknown>; query?: () => Promise<unknown> }): {
  factory: ClientFactory;
  metaSpy: ReturnType<typeof vi.fn>;
} {
  const metaSpy = vi.fn(impl.meta ?? (async () => ({})));
  const querySpy = vi.fn(impl.query ?? (async () => []));
  const factory: ClientFactory = () =>
    ({
      meta: metaSpy,
      query: querySpy,
      invalidateMeta: vi.fn(),
    }) as unknown as Client;
  return { factory, metaSpy };
}

/** Wrap a composable call inside a Vue component so lifecycle hooks run. */
function withComposable<T>(fn: () => T): { ret: T; unmount: () => void } {
  let ret!: T;
  const Harness = defineComponent({
    setup() {
      ret = fn();
      return () => h("div");
    },
  });
  const wrapper = mount(Harness);
  return { ret, unmount: () => wrapper.unmount() };
}

afterEach(() => {
  resetValueHelpCache();
  resetDefaultClientFactory();
});

describe("useAsValueHelp (eager-on-mount)", () => {
  it("fires a single meta fetch on mount and populates resolved", async () => {
    const meta = buildAuthorMeta();
    const { factory, metaSpy } = makeFactory({ meta: async () => meta });
    setDefaultClientFactory(factory);

    const info: ValueHelpInfo = { url: "/authors", targetField: "id" };
    const model = ref<{ value: unknown }>({ value: undefined });

    const { ret: vh, unmount } = withComposable(() =>
      useAsValueHelp({ info, model: model.value, onBlur: () => {} }),
    );

    await nextTick();
    await vh.kickoff();

    expect(metaSpy).toHaveBeenCalledTimes(1);
    expect(vh.resolved.value).not.toBeNull();
    expect(vh.resolved.value!.labelField).toBe("name");
    expect(vh.resolved.value!.descrField).toBe("bio");
    expect(vh.status.value).toBe("ready");

    unmount();
  });

  it("calling kickoff() again after mount does not re-fetch", async () => {
    const meta = buildAuthorMeta();
    const { factory, metaSpy } = makeFactory({ meta: async () => meta });
    setDefaultClientFactory(factory);

    const info: ValueHelpInfo = { url: "/authors", targetField: "id" };
    const model = ref<{ value: unknown }>({ value: undefined });

    const { ret: vh, unmount } = withComposable(() =>
      useAsValueHelp({ info, model: model.value, onBlur: () => {} }),
    );

    await vh.kickoff();
    await vh.kickoff();

    expect(metaSpy).toHaveBeenCalledTimes(1);

    unmount();
  });

  it("flips status = 'error' on fetch rejection", async () => {
    const { factory } = makeFactory({
      meta: async () => {
        throw new Error("forbidden");
      },
    });
    setDefaultClientFactory(factory);

    const info: ValueHelpInfo = { url: "/authors", targetField: "id" };
    const model = ref<{ value: unknown }>({ value: undefined });

    const { ret: vh, unmount } = withComposable(() =>
      useAsValueHelp({ info, model: model.value, onBlur: () => {} }),
    );

    await nextTick();
    await vh.kickoff();

    expect(vh.resolved.value).toBeNull();
    expect(vh.status.value).toBe("error");

    unmount();
  });
});

describe("useAsValueHelp clear", () => {
  // The default picker's "×" passes the emptied value of a required key (`null` for a number id).
  it("clear(value) sets the model to the given value and empties the search", async () => {
    const { factory } = makeFactory({ meta: async () => buildAuthorMeta() });
    setDefaultClientFactory(factory);
    const model = { value: 7 as unknown };

    const { ret: vh, unmount } = withComposable(() =>
      useAsValueHelp({ info: { url: "/authors", targetField: "id" }, model, onBlur: () => {} }),
    );
    await vh.kickoff();
    vh.searchText.value = "ann";

    vh.clear(null);

    expect(model.value).toBeNull();
    expect(vh.searchText.value).toBe("");
    unmount();
  });
});

describe("useAsValueHelp: a search on demand", () => {
  // WHY: the type had neither, so a picker of the app could not ask again after a failed search.
  it("`pending` until the text is answered, and `searchNow` asks again after a failure", async () => {
    const meta = buildAuthorMeta();
    const query = vi.fn(async (): Promise<unknown> => [{ id: 1, name: "Ann" }]);
    setDefaultClientFactory(makeFactory({ meta: async () => meta, query }).factory);
    const { ret, unmount } = withComposable(() =>
      useAsValueHelp({
        info: { url: "/authors", targetField: "id" },
        model: { value: undefined },
        onBlur: () => {},
      }),
    );
    const { pending, failed, results, searchText, searchNow } = ret;
    await vi.waitFor(() => expect([pending.value, results.value.length]).toEqual([false, 1]));

    query.mockRejectedValueOnce(new Error("offline"));
    searchText.value = "ann";
    expect(pending.value).toBe(true);
    searchNow();
    await vi.waitFor(() => expect([failed.value, pending.value]).toEqual([true, false]));
    searchNow();
    await vi.waitFor(() => expect([failed.value, results.value.length]).toEqual([false, 1]));
    unmount();
  });
});
