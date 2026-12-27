import { Client } from "@atscript/db-client";
import { getUiTexts, type ColumnDef } from "@atscript/ui";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openOrders, orders, type Row } from "../__tests__/quick-view-helpers";
import { startTableState } from "../__tests__/table-helpers";
import { quickViewOf, type QuickViewMap } from "./quick-view";

let warnings: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "Date", "performance"] });
  warnings = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const settle = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve();
};

async function setup(map: QuickViewMap, client?: Client) {
  const table = openOrders();
  const { state } = startTableState({
    def: table.def,
    clientFactory: table.clientFactory,
    pages: vi.fn(table.pages),
  });
  state.quickViewMap.value = map;
  const view = quickViewOf(state, { texts: getUiTexts(), client: () => client });
  const column = (path: string): ColumnDef => table.def.columns.find((c) => c.path === path)!;
  const customer = column("customerId");
  // As the cells do, which render again when a name lands.
  for (let i = 0; i < 2; i++) {
    view.offers(customer);
    for (const row of orders) state.cellText(row, customer);
    await settle();
  }
  const show = (row: Row, path = "customerId") => view.open(row, column(path));
  const now = () => view.content.value!;
  return { ...table, state, view, column, customer, show, now };
}

describe("a quick view", () => {
  it("shows the name at once, then what the model marks, as a table writes it", async () => {
    const { show, now, reads } = await setup({ customerId: true });
    expect(now()).toBeNull();
    show(orders[0]!);
    expect(now()).toMatchObject({
      phase: "wait",
      title: "Harbour Lane",
      description: null,
      facts: [
        { path: "city", label: "City", text: undefined },
        { path: "openAmount", label: "Open amount", text: undefined, isNumber: true },
      ],
      link: undefined,
    });
    await settle();
    expect(now()).toMatchObject({
      phase: "ready",
      title: "Harbour Lane",
      description: "Design",
      facts: [
        { path: "city", text: "Hamburg" },
        { path: "openAmount", text: "€312.00" },
      ],
    });
    expect(now().record).toMatchObject({ id: 1, currency: "EUR" });
    expect(reads).toEqual([
      ["/api/customers", ["id", "name", "trade", "city", "openAmount", "currency"]],
    ]);
  });

  it("takes other fields for one page, and leaves out what the user may not read", async () => {
    const table = await setup({
      customerId: ["phone", "nothing"],
      productId: { fields: ["stock"] },
    });
    table.show(orders[0]!);
    await settle();
    expect(table.now().facts).toEqual([{ path: "phone", label: "Phone", text: "118" }]);
    table.show(orders[0]!, "productId");
    await settle();
    expect(table.now()).toMatchObject({ title: "Desk lamp", facts: [{ text: "143" }] });
  });

  it("shows an empty value as an empty text", async () => {
    const { show, now } = await setup({ customerId: true });
    show(orders[1]!);
    await settle();
    expect(now().facts[0]).toMatchObject({ path: "city", text: "" });
  });

  it("does without a map: a page of its own opens it for any column of keys", async () => {
    const { show, now } = await setup({});
    show(orders[0]!, "note");
    expect(now()).toBeNull();
    show({ customerId: null });
    expect(now()).toBeNull();
    show(orders[0]!);
    await settle();
    expect(now()).toMatchObject({ phase: "ready", description: "Design" });
  });

  it("does nothing more once it is closed", async () => {
    const { show, now, view, server, reads } = await setup({ customerId: true });
    server.close();
    show(orders[0]!);
    await settle();
    view.close();
    server.open();
    await settle();
    vi.advanceTimersByTime(1000);
    expect(now()).toBeNull();
    expect(reads).toHaveLength(1);
  });
});

describe("loading", () => {
  it("says so after 150 ms, and then for 300 ms", async () => {
    const { show, now, server } = await setup({ customerId: true });
    server.close();
    show(orders[0]!);
    await settle();
    vi.advanceTimersByTime(149);
    expect(now().phase).toBe("wait");
    vi.advanceTimersByTime(1);
    expect(now().phase).toBe("loading");
    server.open();
    await settle();
    vi.advanceTimersByTime(299);
    expect(now()).toMatchObject({ phase: "loading", record: undefined });
    vi.advanceTimersByTime(1);
    expect(now().phase).toBe("ready");
  });

  it("asks once for a record read a moment ago, or being read", async () => {
    const { show, now, view, reads } = await setup({ customerId: true });
    show(orders[0]!);
    view.close();
    show(orders[0]!);
    await settle();
    view.close();
    show(orders[0]!);
    await settle();
    expect(now().phase).toBe("ready");
    expect(reads).toHaveLength(1);
    vi.advanceTimersByTime(5001);
    view.close();
    show(orders[0]!);
    await settle();
    expect(reads).toHaveLength(2);
  });

  it("drops a late answer for the record before", async () => {
    const { show, now, server } = await setup({ customerId: true });
    server.close();
    show(orders[0]!);
    await settle();
    show(orders[1]!);
    expect(now()).toMatchObject({ title: "Oakmoor", phase: "wait" });
    server.open();
    await settle();
    expect(now()).toMatchObject({ title: "Oakmoor", description: "Shop", phase: "ready" });
  });
});

describe("no record", () => {
  it("there is none", async () => {
    const { show, now, view, customer } = await setup({ customerId: { href: "/customers/$1" } });
    show(orders[2]!);
    expect(now().link).toBeDefined();
    await settle();
    expect(now()).toMatchObject({ phase: "none", title: "9", facts: [], link: undefined });
    expect(view.offers(customer)).toBe(true);
  });

  // WHY: names that lose their line while the user still reads look like a mistake.
  it("a refusal makes the names of the column plain with the next rows", async () => {
    const { show, now, view, customer, server, state } = await setup({ customerId: true });
    server.status = 403;
    show(orders[0]!);
    await settle();
    expect(now().phase).toBe("none");
    expect(view.offers(customer)).toBe(true);
    void state.query();
    await settle();
    expect(view.offers(customer)).toBe(false);
  });

  it.each([0, 500, 429])("status %s: asks again when the user says so", async (status) => {
    const { show, now, view, server, state, customer } = await setup({ customerId: true });
    server.status = status;
    show(orders[0]!);
    await settle();
    expect(now()).toMatchObject({ phase: "failed", link: undefined });
    expect(now().error?.message === "Not available offline").toBe(status === 0);
    server.status = 200;
    view.retry();
    expect(now().phase).toBe("wait");
    await settle();
    expect(now()).toMatchObject({ phase: "ready", error: undefined });
    void state.query();
    await settle();
    expect(view.offers(customer)).toBe(true);
  });
});

describe("the cells that offer it", () => {
  it("are those of columns of keys, once it is known that the user may read the records", async () => {
    const { view, column, customer } = await setup({
      customerId: true,
      note: true,
      productId: null,
    });
    expect(view.offers(customer)).toBe(true);
    expect(view.offers(column("note"))).toBe(false);
    expect(view.offers(column("productId"))).toBe(false);
    expect(view.offers(column("resellerId"))).toBe(false);
  });

  it("are none where nothing is marked, and a developer hears why", async () => {
    const { view, column } = await setup({ productId: true });
    view.offers(column("productId"));
    await settle();
    expect(view.offers(column("productId"))).toBe(false);
    expect(warnings).toHaveBeenCalledWith(expect.stringContaining("nothing to show"));
  });

  it("are none where the user may not read what would be shown", async () => {
    const { view, column, server, state } = await setup({});
    server.hidden = ["stock"];
    state.quickViewMap.value = { productId: ["stock"] };
    view.offers(column("productId"));
    await settle();
    expect(view.offers(column("productId"))).toBe(false);
    state.quickViewMap.value = { productId: { fields: ["stock"], href: "/products/$1" } };
    expect(view.offers(column("productId"))).toBe(true);
  });

  it.each([
    [403, false],
    [503, true],
  ])("a description that answers %s: %s", async (status, offered) => {
    const { view, column, server } = await setup({ productId: ["stock"] });
    server.metaStatus = status;
    expect(view.offers(column("productId"))).toBe(false);
    await settle();
    expect(view.offers(column("productId"))).toBe(offered);
  });

  it("ask nothing where the row has the name of the record", async () => {
    const { view, column, metas, show, now } = await setup({ resellerId: true, customerId: null });
    metas.mockClear();
    expect(view.offers(column("resellerId"))).toBe(true);
    await settle();
    expect(metas).not.toHaveBeenCalled();
    show(orders[0]!, "resellerId");
    expect(now().title).toBe("Oak (old)");
    await settle();
    expect(now().title).toBe("Oakmoor");
  });
});

const hrefOf = async (href: unknown, value: unknown = "a/1") => {
  const { view, column } = await setup({ productId: { href: href as string } });
  return view.linkOf({ productId: value }, column("productId"));
};

describe("the page of the record", () => {
  it("is a text with a place for the key, as in an action of the server, or a function", async () => {
    expect(await hrefOf("/products/$1")).toEqual({
      href: "/products/a%2F1",
      text: "Open product",
    });
    expect((await hrefOf((sku: string) => `/p?sku=${sku}`))?.href).toBe("/p?sku=a/1");
    expect((await hrefOf("https://shop.example/$1"))?.href).toBe("https://shop.example/a%2F1");
    expect((await hrefOf("//shop.example/$1"))?.href).toBe("//shop.example/a%2F1");
  });

  it.each([
    ["javascript:alert('$1')"],
    [" java\nscript:alert(1)"],
    ["data:text/html,$1"],
    ["vbscript:x"],
    ["https://"],
    [() => "javascript:alert(1)"],
    [() => null],
    [() => 5],
  ])("is none for %j", async (href) => {
    expect(await hrefOf(href)).toBeUndefined();
  });

  // WHY: a browser takes `/products/..` for `/`.
  it("is none for a key that is a step up", async () => {
    expect(await hrefOf("/products/$1", "..")).toBeUndefined();
    expect(await hrefOf("/products/$1", ".")).toBeUndefined();
    expect(await hrefOf("/products/$1", "")).toBeUndefined();
  });

  it("is none where the function throws", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const link = await hrefOf(() => {
      throw new Error("no");
    });
    expect(link).toBeUndefined();
    await settle();
    expect(logged).toHaveBeenCalledOnce();
  });

  it("a plain click goes there through the client and closes; any other is the browser's", async () => {
    const navigate = vi.fn();
    const client = new Client("/api/orders", { metaStore: false, navigate });
    const { show, now, view } = await setup({ customerId: { href: "/customers/$1" } }, client);
    show(orders[0]!);
    const newTab = new MouseEvent("click", { cancelable: true, metaKey: true });
    view.follow(newTab);
    expect(newTab.defaultPrevented).toBe(false);
    expect(now()).not.toBeNull();
    const plain = new MouseEvent("click", { cancelable: true });
    view.follow(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(now()).toBeNull();
    await settle();
    expect(navigate).toHaveBeenCalledWith("/customers/1");
  });
});

it("one table has one quick view", async () => {
  const { state, view } = await setup({});
  expect(quickViewOf(state, { texts: getUiTexts(), client: () => undefined })).toBe(view);
});
