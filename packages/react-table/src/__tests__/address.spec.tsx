import { useEffect, useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { parseSearch } from "@atscript/ui-table";
import {
  AsTableRoot,
  useTable,
  useTableSearch,
  useTableState,
  useTableUrlQuery,
  type AsTableHandle,
  type AsTableRootProps,
  type UseTableOptions,
  type UseTableUrlQueryOptions,
} from "../index";
import { click, input, render, settle } from "./helpers";
import { server } from "./server";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** The address of a page. A real router takes a moment, and may spell it its own way. */
function useAddress({ ms = 0, spell = (search: string) => search } = {}) {
  const [search, setSearch] = useState("");
  const go = (next: string) => void setTimeout(() => setSearch(spell(next)), ms);
  return { search, go };
}

const spelledByBrowser = (search: string) => {
  const text = new URLSearchParams(search).toString();
  return text && `?${text}`;
};

const Search = ({ id }: { id: string }) => <input id={id} {...useTableSearch().inputProps} />;
const Sorted = () => useTableState((state) => state.sorters[0]?.field ?? "none");

/** Letter by letter, as fast as people do. */
async function typeSlowly(field: HTMLInputElement, text: string) {
  field.focus();
  for (const letter of text) {
    input(field, field.value + letter);
    await wait(10);
  }
}

describe("two tables in one address", () => {
  const apis = [server(), server()] as const;
  interface TableProps {
    address: ReturnType<typeof useAddress>;
    options: UseTableUrlQueryOptions;
  }
  function Table({ address, options }: TableProps) {
    const urlQuery = useTableUrlQuery({ search: address.search, replace: address.go }, options);
    const { prefix } = options;
    const api = apis[prefix === "a" ? 0 : 1];
    return (
      <AsTableRoot {...urlQuery} url={api.url} clientFactory={api.clientFactory}>
        {(state) => (
          <>
            <Search id={prefix!} />
            <output id={`sort-${prefix}`}>{state.sorters[0]?.field}</output>
          </>
        )}
      </AsTableRoot>
    );
  }
  function Page({ ms }: { ms: number }) {
    const address = useAddress({ ms });
    return (
      <>
        <Table address={address} options={{ prefix: "a" }} />
        <Table address={address} options={{ prefix: "b" }} />
        <output id="address">{address.search}</output>
      </>
    );
  }

  it.each([0, 60])("both changes of one moment stay, with a router of %i ms", async (ms) => {
    const { container } = await render(<Page ms={ms} />);
    const [a, b] = container.querySelectorAll("input");
    input(a!, "one");
    input(b!, "two");
    const address = () => container.querySelector("#address")!.textContent;
    await vi.waitFor(() => {
      expect(address()).toContain("a.$search=one");
      expect(address()).toContain("b.$search=two");
    });
    const both = address();
    // Nothing that comes later takes one of them back.
    await wait(ms * 2 + 40);
    expect(address()).toBe(both);
    expect([a!.value, b!.value]).toEqual(["one", "two"]);
  });

  it("neither undoes what is typed in the other while the router is on its way", async () => {
    const { container } = await render(<Page ms={60} />);
    const [a, b] = container.querySelectorAll("input");
    for (const letter of "abcdef") {
      input(a!, a!.value + letter);
      await wait(8);
      input(b!, b!.value + letter);
      await wait(8);
    }
    await vi.waitFor(() => {
      const address = container.querySelector("#address")!.textContent;
      expect(address).toContain("a.$search=abcdef");
      expect(address).toContain("b.$search=abcdef");
    });
    expect([a!.value, b!.value]).toEqual(["abcdef", "abcdef"]);
  });
});

describe("Back before the router has rendered what the table wrote", () => {
  it("shows the address it goes back to", async () => {
    const api = server();
    let onItsWay: ReturnType<typeof setTimeout>;
    function Page() {
      const [search, setSearch] = useState("");
      const go = (next: string) => void (onItsWay = setTimeout(() => setSearch(next), 60));
      const urlQuery = useTableUrlQuery({ search, replace: go, push: go }, { mode: "push" });
      return (
        <AsTableRoot {...urlQuery} url={api.url} clientFactory={api.clientFactory}>
          <Search id="search" />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const field = container.querySelector("input")!;
    input(field, "one");
    await wait(20);
    expect(field.value).toBe("one");
    clearTimeout(onItsWay!);
    window.dispatchEvent(new PopStateEvent("popstate"));
    await vi.waitFor(() => expect(field.value).toBe(""));
  });
});

describe("a router that spells the address its own way", () => {
  it("does not undo what is typed", async () => {
    const api = server();
    function Page() {
      const address = useAddress({ ms: 60, spell: spelledByBrowser });
      const urlQuery = useTableUrlQuery({ search: address.search, replace: address.go });
      return (
        <AsTableRoot {...urlQuery} url={api.url} clientFactory={api.clientFactory}>
          <Search id="search" />
          <output>{address.search}</output>
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const field = container.querySelector("input")!;
    await typeSlowly(field, "Item 123");
    expect(field.value).toBe("Item 123");
    await wait(140);
    expect(field.value).toBe("Item 123");
    expect(container.querySelector("output")!.textContent).toContain("%24search=Item+123");
  });

  it("does not undo it with `urlQuery` in a state of its own", async () => {
    const api = server();
    function Page() {
      const [query, setQuery] = useState("");
      const store = (next: string) =>
        void setTimeout(() => setQuery(spelledByBrowser(next).slice(1)), 60);
      return (
        <AsTableRoot
          url={api.url}
          clientFactory={api.clientFactory}
          urlQuery={query}
          onUrlQueryChange={store}
        >
          <Search id="search" />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const field = container.querySelector("input")!;
    await typeSlowly(field, "Item 123");
    await wait(140);
    expect(field.value).toBe("Item 123");
  });

  it("goes back all the same", async () => {
    const api = server();
    function Page() {
      const address = useAddress({ spell: spelledByBrowser });
      const urlQuery = useTableUrlQuery({ search: address.search, replace: address.go });
      return (
        <AsTableRoot {...urlQuery} url={api.url} clientFactory={api.clientFactory}>
          <output>
            <Sorted />
          </output>
          <button type="button" onClick={() => address.go("?$sort=price")} />
          <button type="button" onClick={() => address.go("")} />
        </AsTableRoot>
      );
    }
    const { container } = await render(<Page />);
    const [to, back] = container.querySelectorAll("button");
    await click(to);
    expect(container.querySelector("output")!.textContent).toBe("price");
    await click(back);
    await settle();
    expect(container.querySelector("output")!.textContent).toBe("none");
  });
});

it("goes from a plus to a space, which are two texts", async () => {
  const api = server();
  function Page() {
    const address = useAddress();
    const urlQuery = useTableUrlQuery({ search: address.search, replace: address.go });
    return (
      <AsTableRoot {...urlQuery} url={api.url} clientFactory={api.clientFactory}>
        <Search id="search" />
        <button type="button" onClick={() => address.go("?$search=a%2Bb")} />
        <button type="button" onClick={() => address.go("?$search=a+b")} />
      </AsTableRoot>
    );
  }
  const { container } = await render(<Page />);
  const [plus, space] = container.querySelectorAll("button");
  const field = container.querySelector("input")!;
  await click(plus);
  await settle();
  expect(field.value).toBe("a+b");
  await click(space);
  await settle();
  expect(field.value).toBe("a b");
});

/** A new filter waits for the next one for half a second. */
const settled = () => wait(560);

describe("a filter of the address that is a plain `field=value`", () => {
  async function open(
    first: string,
    { ms = 0, props = {} as AsTableRootProps, options = {} as UseTableUrlQueryOptions } = {},
  ) {
    const api = server();
    const now = {} as { table: AsTableHandle; address: string; go: (search: string) => void };
    const show = (next: typeof now) => void Object.assign(now, next);
    function Page() {
      const [address, setSearch] = useState(first);
      const go = (next: string) => void setTimeout(() => setSearch(next), ms);
      const urlQuery = useTableUrlQuery({ search: address, replace: go }, options);
      const table = useTable({
        url: api.url,
        clientFactory: api.clientFactory,
        ...urlQuery,
        ...(props as UseTableOptions),
      });
      useEffect(() => show({ table, address, go }));
      return <AsTableRoot table={table} />;
    }
    await render(<Page />);
    await settle();
    const asked = () =>
      api.pages.mock.calls.map(([query, page]) => [(query as { filter?: unknown }).filter, page]);
    return { asked, table: now.table, address: () => parseSearch(now.address), go: now.go };
  }

  it.each([
    ["?tab=2&status=on", 0],
    ["?tab=2&status=on&$snapshot", 0],
    ["?tab=2&status=on", 40],
  ])("stays cleared once it is cleared: %s, with a router of %i ms", async (first, ms) => {
    const { asked, table, address, go } = await open(first, {
      ms,
      props: { defaultSorters: [{ field: "name", direction: "asc" }] },
    });
    expect(asked()).toEqual([[{ status: "on" }, 1]]);
    table.resetFilters();
    await settled();
    expect(table.getState().filters).toEqual({});
    expect(asked().slice(1)).toEqual([[undefined, 1]]);
    const isSnapshot = first.includes("$snapshot");
    expect(address()).toEqual({
      tab: "2",
      ...(!isSnapshot && { $sort: "name" }),
      $snapshot: null,
    });
    go("?status=off");
    await settled();
    expect(asked().slice(2)).toEqual([[{ status: "off" }, 1]]);
  });

  it.each([
    ["`preserveKeys` says so", { options: { preserveKeys: ["status"] } }],
    ["no filter is in the address", { props: { urlQuerySync: { filters: false } } }],
  ])("is the page's own when %s, and a change asks once", async (_, given) => {
    const { asked, table, address } = await open("?status=on&tab=2", given);
    expect(asked()).toEqual([[undefined, 1]]);
    table.set({ pagination: { page: 2, itemsPerPage: 25 } });
    await settled();
    expect(asked().slice(1)).toEqual([[undefined, 2]]);
    expect(address()).toMatchObject({ status: "on", tab: "2", $skip: "25" });
  });
});
