import { vi } from "vitest";
import {
  AsAnalyticalTable,
  AsTableRoot,
  useTable,
  type AsAnalyticalTableProps,
  type AsTableControls,
  type AsTableHandle,
  type UseTableOptions,
} from "../index";
import { click, render, settle } from "./helpers";
import type { salesServer } from "./sales";

export const SUM = { fn: "sum", field: "revenue" } as const;
export const COUNT = { fn: "count", field: "*" } as const;

export type SalesApi = Awaited<ReturnType<typeof salesServer>>;

interface PageOptions extends AsAnalyticalTableProps {
  table?: UseTableOptions;
  controls?: AsTableControls;
}

/** A page with the groups alone. */
export async function page(
  api: SalesApi,
  { table: options, controls, ...props }: PageOptions = {},
) {
  let table!: AsTableHandle;
  function Page() {
    const own = useTable({
      url: api.url,
      clientFactory: api.clientFactory,
      defaultGrouping: { by: ["country", "channel"], totals: [SUM, COUNT] },
      queryRows: false,
      ...options,
    });
    table = own;
    return (
      <AsTableRoot table={own} controls={controls}>
        <AsAnalyticalTable {...props} />
      </AsTableRoot>
    );
  }
  const view = await render(<Page />);
  // The first table loads the rules of a grouping.
  await vi.waitFor(() => {
    if (table.getState().loadingMetadata) throw new Error("It is still loading.");
  });
  await settle();
  return { ...view, table };
}

export const textOf = (element: Element) => element.textContent!.replaceAll(/\s+/g, " ").trim();
export const all = (root: ParentNode, selector: string) => [
  ...root.querySelectorAll<HTMLElement>(selector),
];
export const menu = () => document.querySelector<HTMLElement>("[role=menu]")!;
export const panel = () => document.querySelector<HTMLElement>(".as-grouping-panel")!;
export const items = () => all(menu(), "[role^=menuitem]");
export const item = (text: string) => items().find((one) => textOf(one) === text);
/** The items of the open menu: `*` chosen, `-` not available. */
export const entries = () =>
  items().map((one) => {
    const chosen = one.getAttribute("aria-checked") === "true" ? "*" : "";
    return chosen + (one.getAttribute("aria-disabled") ? "-" : "") + textOf(one);
  });
/** Presses an item that closes the menu, and waits until the focus is given on. */
export async function pick(text: string) {
  await click(item(text));
  await new Promise((resolve) => setTimeout(resolve, 5));
  await settle();
}

export const dialog = async () => {
  const found = await vi.waitFor(() => {
    const one = document.querySelector<HTMLElement>("[role=dialog]");
    if (!one) throw new Error("There is no dialog.");
    return one;
  });
  await settle();
  return found;
};
