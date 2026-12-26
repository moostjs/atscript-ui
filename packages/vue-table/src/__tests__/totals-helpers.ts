import type { AggregateQuery, FilterExpr } from "@uniqu/core";
import type { Client } from "@atscript/db-client";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h, reactive, type VNode } from "vue";
import { vi } from "vitest";
import AsTableRoot from "../components/as-table-root.vue";
import { clearTableCache } from "../composables/use-table";
import type { ReactiveTableState } from "../types";
import { stubClient } from "./helpers";
import { openSales, saleRows, type Row } from "../../../ui-core/src/__tests__/sales-helpers";

export const saleRowsOfTest = saleRows();

/** The sales in a real database, behind a client whose answers the test can hold back. */
export async function openSalesClient(rows: Row[] = saleRowsOfTest) {
  const sales = await openSales(rows);
  let held: (() => void)[] | null = null;
  let isHeld: (query: AggregateQuery) => boolean = () => true;
  let failure: Error | null = null;
  const gate = {
    /** Until `open`: for all questions, or for those that `fits` names. */
    close(fits: typeof isHeld = () => true) {
      held ??= [];
      isHeld = fits;
    },
    open() {
      const waiting = held ?? [];
      held = null;
      for (const go of waiting) go();
    },
    fail: (error: Error | null) => (failure = error),
  };
  const answer = async <T>(query: AggregateQuery, read: () => Promise<T>): Promise<T> => {
    const error = failure;
    if (held && isHeld(query)) await new Promise<void>((resolve) => held!.push(resolve));
    if (error) throw error;
    return read();
  };
  // The database cannot search: the search is left out, and seen in the calls.
  const aggregate = vi.fn((query: AggregateQuery) => {
    const { $search: _, ...controls } = query.controls as Record<string, unknown>;
    return answer(query, () => sales.run({ ...query, controls } as AggregateQuery));
  });
  const pages = vi.fn(async (query: { filter?: FilterExpr }, page = 1, size = 50) => {
    const found = await sales.find(query.filter ?? {});
    const data = found.slice((page - 1) * size, page * size);
    return { data, count: found.length, page, itemsPerPage: size, pages: 1 };
  });
  const meta = vi.fn(async () => sales.meta);
  const client = stubClient({ aggregate, pages, meta } as never) as Client;
  return { client, aggregate, pages, meta, gate };
}
export type SalesClient = Awaited<ReturnType<typeof openSalesClient>>;

/** For a user who may see no field to group by and none to total. */
export function hideMarks({ meta }: SalesClient): void {
  const read = meta.getMockImplementation()!;
  meta.mockImplementation(async () =>
    JSON.parse(
      JSON.stringify(await read()).replaceAll(
        /"db\.column\.(dimension|measure)":true/gu,
        '"x":true',
      ),
    ),
  );
}

/** For a user who may not see this field: the server does not tell of it. */
export function hideField({ meta }: SalesClient, field: string): void {
  const read = meta.getMockImplementation()!;
  meta.mockImplementation(async () => {
    const { type, fields, ...rest } = structuredClone(await read()) as any;
    delete type.type.props[field];
    delete fields[field];
    return { ...rest, type, fields };
  });
}

/** Lets code be loaded, and the requests of several levels, one after the other, be answered. */
export async function settle(): Promise<void> {
  await flushPromises();
  await vi.dynamicImportSettled();
  for (let i = 0; i < 8; i++) await flushPromises();
}

/** `render` inside of an `<AsTableRoot>` over the sales. `props` can be changed. */
export function mountSales(
  sales: SalesClient,
  given: Record<string, unknown>,
  render: () => VNode | VNode[],
) {
  const props = reactive({ ...given });
  const wrapper = mount(
    defineComponent({
      setup: () => () =>
        h(
          AsTableRoot as unknown as Parameters<typeof h>[0],
          {
            url: "/sales",
            clientFactory: () => sales.client,
            queryRows: false,
            timeZone: "Europe/Berlin",
            ...props,
          },
          { default: render },
        ),
    }),
    { attachTo: document.body },
  );
  const { state } = wrapper.findComponent(AsTableRoot).vm as unknown as {
    state: ReactiveTableState;
  };
  return { wrapper, state, props };
}

export function cleanUp(): void {
  clearTableCache();
  document.body.innerHTML = "";
}
