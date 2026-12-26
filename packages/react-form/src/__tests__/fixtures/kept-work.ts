import type { KeptOrder } from "./kept-order.as";

// As in docs/forms/keep-unfinished.md: what an app writes, only the names differ.

export interface KeptWork {
  /** The order as it was loaded. */
  base: Partial<KeptOrder>;
  /** What the user has made of it. */
  data: Partial<KeptOrder>;
}

export function readKept(key: string): KeptWork | undefined {
  const text = localStorage.getItem(key);
  return text ? (JSON.parse(text) as KeptWork) : undefined;
}

export function keep(key: string, { base, data }: KeptWork): void {
  const { apiKey: _secret, ...safe } = data;
  localStorage.setItem(key, JSON.stringify({ base, data: safe }));
}

export function forget(key: string): void {
  localStorage.removeItem(key);
}
