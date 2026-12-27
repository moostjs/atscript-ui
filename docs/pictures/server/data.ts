import type { Customer } from "../shop/customer.as";
import type { Order } from "../shop/order.as";
import type { Sale } from "../shop/sale.as";

// The made-up shop of all pictures. No name in it belongs to somebody, and each run has the same rows.

/** The types of the shop are classes; their rows are plain objects. */
type Row<T> = Pick<T, keyof T>;

/** The day of all pictures. `make.mjs` stops the clock of the browser here. */
export const TODAY = "2026-08-19";

/** Numbers from 0 to 1 in the same order each time (mulberry32). */
function numbers(seed: number) {
  let at = seed;
  return () => {
    at = (at + 0x6d2b79f5) | 0;
    let t = Math.imul(at ^ (at >>> 15), 1 | at);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const day = (back: number) =>
  new Date(Date.parse(TODAY) - back * 86_400_000).toISOString().slice(0, 10);

export const customers: Row<Customer>[] = [
  ["Harbour Teas", "Hamburg"],
  ["Blue Door Books", "Utrecht"],
  ["Lindgren & Daughters", "Malmö"],
  ["Corner Bakery", "Vienna"],
  ["Oak Street Bikes", "Lyon"],
  ["Mill Lane Flowers", "Zurich"],
  ["Northlight Studio", "Bergen"],
  ["Paper & Ink", "Ghent"],
  ["Riverside Café", "Basel"],
  ["Copper Kettle", "Berlin"],
].map(([name, city], index) => ({ id: 101 + index, name: name!, city: city! }));

export const orders: Row<Order>[] = (() => {
  const next = numbers(7);
  return Array.from({ length: 132 }, (_, index): Row<Order> => {
    const back = Math.floor(index / 3) - 10;
    const status = back < 2 ? "open" : back < 9 ? (next() < 0.5 ? "open" : "paid") : "shipped";
    return {
      id: 1132 - index,
      customerId: 101 + Math.floor(next() * customers.length),
      status,
      due: day(back),
      total: (20 + next() * next() * 900).toFixed(2),
    };
  });
})();

export const sales: Row<Sale>[] = (() => {
  const next = numbers(26);
  const nextCost = numbers(4);
  const countries = ["Germany", "Germany", "Germany", "France", "France", "Netherlands", "Austria"];
  const from = Date.UTC(2025, 0, 1);
  const days = (Date.parse(TODAY) - from) / 86_400_000;
  const all = Array.from({ length: 2600 }, (): Row<Sale> => {
    const inSwitzerland = next() < 0.12;
    const country = inSwitzerland ? "Switzerland" : countries[Math.floor(next() * 7)]!;
    // The shop grows slowly.
    const at = from + Math.floor(days * next() ** 0.95) * 86_400_000;
    return {
      id: 0,
      country,
      channel: next() < 0.62 ? "web" : "store",
      soldAt: at + (8 + Math.floor(next() * 11)) * 3_600_000,
      currency: inSwitzerland && next() < 0.85 ? "CHF" : "EUR",
      revenue: (12 + next() * next() * 260).toFixed(2),
      shippingCost: "0",
      parcels: 1 + Math.floor(next() * next() * 4),
    };
  });
  all.sort((a, b) => a.soldAt - b.soldAt);
  for (const [index, sale] of all.entries()) {
    sale.id = index + 1;
    sale.shippingCost = (sale.parcels * (3.4 + 3 * nextCost()) * (1 - index / 60_000)).toFixed(2);
  }
  return all;
})();
