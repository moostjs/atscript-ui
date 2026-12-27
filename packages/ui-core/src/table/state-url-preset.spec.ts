import type { PresetSnapshot } from "@atscript/ui-table";
import { beforeAll, describe, expect, it } from "vitest";
import { nextTick, ref } from "vue";
import { presetsHandle } from "../__tests__/preset-helpers";
import { openSales, saleRows, startSales, type Sales } from "../__tests__/sales-helpers";
import { createUrlQuerySync } from "./url-query-sync";

let sales: Sales;
beforeAll(async () => {
  sales = await openSales(saleRows());
});

const country = (value: string) => ({ country: [{ type: "eq" as const, value: [value] }] });
const views: Record<string, PresetSnapshot> = {
  germany: { filterOps: country("DE") },
  narrow: { columns: { columnNames: ["id"] } },
};

/** A table with the browser's history: every address it writes is an entry, as with `mode: "push"`. */
async function setup(query = "") {
  const { handle } = presetsHandle(views);
  const url = ref<string | undefined>(query);
  const entries = [query];
  const urlQueryReady = ref(false);
  const table = await startSales(sales, {
    grouping: null,
    query: {
      urlQueryReady,
      onUrlQueryChange: (next: string) => {
        entries.push(next);
        url.value = next;
      },
    },
    preset: { presetsHandle: handle },
  });
  createUrlQuerySync(table.state, url, urlQueryReady).start();
  await table.load();
  const { preset } = table.state;
  return {
    ...table,
    handle,
    entries,
    /** The active preset, with `*` as in the picker. */
    named: () => `${preset.activeId.value}${preset.isDirty.value ? " *" : ""}`,
    apply: async (id: string) => {
      preset.apply(id);
      await nextTick();
    },
    go: async (to: string) => {
      url.value = to;
      await nextTick();
      await nextTick();
    },
  };
}

describe("the active preset and the address", () => {
  it("Back and Forward name the preset that was active there", async () => {
    const { state, entries, named, apply, go } = await setup();
    await apply("germany");
    expect(entries).toEqual(["", "country=DE&$snapshot"]);
    state.setFieldFilter("country", country("FR").country);
    await nextTick();
    expect(named()).toBe("germany *");

    await go(entries[0]!);
    expect(named()).toBe("sys:standard");
    expect(state.filters.value).toEqual({});
    await go(entries[1]!);
    expect(named()).toBe("germany");
    await go(entries[2]!);
    expect(named()).toBe("germany *");
    // Forward has shown the input of the filter, which is in no address: it stays.
    await go(entries[0]!);
    expect(named()).toBe("sys:standard *");
    expect(entries).toHaveLength(3);
  });

  it("a preset that leaves the address alone belongs to it from then on", async () => {
    const { entries, named, apply, go } = await setup();
    await apply("narrow");
    expect(entries).toEqual([""]);
    await apply("germany");
    await go("");
    expect(named()).toBe("narrow");
  });

  it("the active one stays with an address that is new to the table, or when the old one is gone", async () => {
    const { handle, named, apply, go } = await setup();
    await apply("germany");
    await go("country=FR&$snapshot");
    expect(named()).toBe("germany *");

    await apply("sys:standard");
    handle.presets.value = handle.presets.value.filter((row) => row.id !== "germany");
    (handle.presetsById.value as Map<string, unknown>).delete("germany");
    await go("country=DE&$snapshot");
    expect(named()).toBe("sys:standard *");
  });

  it("a link the table starts from says nothing of a preset", async () => {
    const { named, apply, go } = await setup("country=DE");
    expect(named()).toBe("sys:standard *");
    await apply("germany");
    // The same state, and `germany` was the last one there.
    await go("country=DE");
    expect(named()).toBe("germany");
  });
});
