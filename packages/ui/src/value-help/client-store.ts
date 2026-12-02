import type { ClientLike } from "@atscript/db-client";
import type { Texts } from "./texts";
import type { SharedSearch } from "./value-help-client";

/**
 * What the value help keeps per dictionary client (one per URL and UI
 * locale): the searches it shares and the texts of its codes.
 */
export interface ClientStore {
  client: ClientLike;
  /**
   * The data drop it was made after (`drops`; `-1` once its client's data
   * changed): a store from before the last drop (`invalidateValueHelpCache`)
   * is replaced on its next use.
   */
  drop: number;
  /** Shared searches by request key (`ValueHelpClient.search`). */
  searches: Map<string, SharedSearch>;
  /** Texts of codes by binding scope and label field (`valueHelpText`). */
  texts: Map<string, Texts>;
  /** The texts of the store this one replaced: they show until their codes are read again. */
  stale?: Map<string, Texts>;
}

let stores = new WeakMap<ClientLike, ClientStore>();
/** Data drops of every client so far. */
let drops = 0;

/**
 * The store of `client`, created on first use — and again after a data drop,
 * keeping the texts of the store it replaces (one back) as `stale`.
 */
export function clientStore(client: ClientLike): ClientStore {
  const prev = stores.get(client);
  if (prev?.drop === drops) return prev;
  // the texts it demotes keep none older
  for (const texts of prev?.texts.values() ?? []) texts.stale = undefined;
  const store: ClientStore = {
    client,
    drop: drops,
    searches: new Map(),
    texts: new Map(),
    stale: prev?.texts,
  };
  stores.set(client, store);
  return store;
}

/** The data of `client`, or of every client, changed: its store is replaced on its next use. */
export function staleClientStores(client?: ClientLike): void {
  if (!client) drops++;
  else {
    const store = stores.get(client);
    if (store) store.drop = -1;
  }
}

/** Drop every client's store, stale texts too (`resetMetaCache`: another viewer). */
export function dropClientStores(): void {
  stores = new WeakMap();
}

/** A monotonic clock (ms) where there is one. */
export function now(): number {
  return typeof performance === "undefined" ? Date.now() : performance.now();
}
