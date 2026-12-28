import { computed, toRaw, type WritableComputedRef } from "../reactivity";
import {
  DEV,
  leadingKey,
  mergeUrlQueryRecord,
  urlQueryConsumesKey,
  urlQueryRecordToString,
  type UrlQueryRecord,
  type UrlQueryRecordInput,
  type UrlQueryRecordOptions,
} from "@atscript/ui-table";
import { ECHO_MS } from "./echoes";
import { isWritersField } from "./url-query-owner";

/**
 * The slice of a router's current route the bridge reads — vue-router's
 * `useRoute()` fits (with or without typed routes).
 */
export interface TableUrlQueryRoute {
  readonly query: UrlQueryRecordInput;
  /** The part behind `#`: every write of the table keeps it. */
  readonly hash?: string;
}

/**
 * The slice of a router the bridge writes through — vue-router's
 * `useRouter()` fits. Structural on purpose: `@atscript/vue-table` has no
 * `vue-router` dependency, and a router with typed-route augmentation is
 * accepted as is.
 */
export interface TableUrlQueryRouter {
  replace(to: { query: UrlQueryRecord; hash?: string }): unknown;
  /** Required only for `mode: "push"` (checked once, at the start). */
  push?(to: { query: UrlQueryRecord; hash?: string }): unknown;
}

/** What tables wrote into an address that its router has not taken over yet, by the route's query. */
const onItsWay = new WeakMap<object, { query: UrlQueryRecord; at: number }>();

/**
 * The query of the address with what the tables have written: two tables that change in one handler
 * keep each other's changes. It ends with the router's answer, or a moment later with a router that
 * gives none.
 */
function writtenQuery(current: UrlQueryRecordInput): UrlQueryRecordInput {
  const last = onItsWay.get(toRaw(current));
  return last && last.at >= Date.now() - ECHO_MS ? last.query : current;
}

function write(
  current: UrlQueryRecordInput,
  query: UrlQueryRecord,
  navigate: (query: UrlQueryRecord) => unknown,
): void {
  const key = toRaw(current);
  const entry = { query, at: Date.now() };
  onItsWay.set(key, entry);
  const result = navigate(query);
  if (!isPromise(result)) return;
  entry.at = Infinity;
  void result.finally(() => {
    if (onItsWay.get(key) === entry) onItsWay.delete(key);
  });
}

const isPromise = (value: unknown): value is Promise<unknown> => value instanceof Promise;

/** Options for {@link createUrlQueryBridge}. */
export interface UseTableUrlQueryOptions {
  /**
   * Navigation mode for outbound writes.
   * - `"replace"` (default) — `router.replace`, no new history entry. Right
   *   for tables that change on every keystroke (search box) so back-button
   *   doesn't step through 30 typing-induced URLs.
   * - `"push"` — `router.push`, every state change becomes a discrete
   *   history entry. Choose when each filter/sort change should be
   *   navigation-recoverable.
   */
  mode?: "replace" | "push";
  /**
   * Namespace for this table's query keys. With `prefix: "t1"` every key the
   * bridge writes becomes `t1.<key>` (`t1.$skip`, `t1.status`, `t1.total>100`)
   * and only keys under that prefix are read back or removed. Keys with no
   * prefix — or another table's prefix — are foreign and preserved untouched,
   * so two tables can share one route.
   */
  prefix?: string;
  /**
   * Host keys (wire form) the table never reads, writes or removes — even
   * when a column has the same name. Without it, a host key that is also a
   * column path (`?team=…` on a table with a `team` column) is read as a
   * user filter. A filter the user sets on such a column stays private to the
   * table: it is kept across navigation but never written to the URL, and
   * the host's value is left alone. Pass a list of keys or a predicate. Only
   * matters without a `prefix`.
   */
  preserveKeys?: UrlQueryRecordOptions["preserveKeys"];
}

/**
 * The table's URL query string as a writable computed over a router's `route.query`. Takes the
 * structural {@link TableUrlQueryRoute} / {@link TableUrlQueryRouter} slices, so nothing here
 * depends on a router.
 *
 * Scope: the bridge owns **only what the table reads back**.
 * A key is the table's iff `urlQueryStringToState` would consume it — see
 * `urlQueryConsumesKey` —, the bridge has written it before, or it is a plain
 * `field=value` on a column whose filter the table keeps in the URL. Read and
 * write therefore agree in both directions: a key the parser ignores (a host
 * flag, an unrecognised `$control`) is never removed, and a key the parser
 * reads is the bridge's to remove. Every write merges into the current
 * `route.query`: foreign keys stay where they are, the table's own keys are
 * written as one block in the table's order.
 */
export function createUrlQueryBridge(
  route: TableUrlQueryRoute,
  router: TableUrlQueryRouter,
  opts: UseTableUrlQueryOptions = {},
): WritableComputedRef<string> {
  const usePush = (opts.mode ?? "replace") === "push";
  if (usePush && typeof router.push !== "function") {
    throw new TypeError('[atscript-ui] useTableUrlQuery: mode "push" needs router.push.');
  }
  const navigate = (query: UrlQueryRecord) => {
    const to = route.hash ? { query, hash: route.hash } : { query };
    return usePush ? router.push?.(to) : router.replace(to);
  };
  const prefix = opts.prefix ? `${opts.prefix}.` : "";
  const recordOpts: UrlQueryRecordOptions = {
    prefix: opts.prefix,
    preserveKeys: opts.preserveKeys,
  };

  // Keys this bridge has written, in their on-the-wire (prefixed) form. A key
  // that drops out of a later write is removed from the query, as is a filter
  // of the table that came with the address; any other key belongs to the page
  // and survives every write.
  const written = new Set<string>();

  function isOwn(key: string): boolean {
    if (prefix) return key.startsWith(prefix);
    return written.has(key) || urlQueryConsumesKey(key) || isWritersField(key);
  }

  // Segments the table emitted on a preserved key are not in the URL, so the
  // getter hands them back (`held`): the table's private filter must survive a
  // navigation that did not write it. `lastSet` / `expectedOwn` keep the echo
  // exact — while the route still reads as what we wrote, the table gets its
  // own string back verbatim (withheld segments and all). `undefined` while
  // nothing is withheld.
  let withheld: { held: string[]; lastSet: string; expectedOwn: string } | undefined;
  const warned = new Set<string>();

  return computed<string>({
    get: () => {
      const own = urlQueryRecordToString(route.query, recordOpts);
      if (!withheld) return own;
      if (own === withheld.expectedOwn) return withheld.lastSet;
      return [own, ...withheld.held].filter(Boolean).join("&");
    },
    set: (urlString) => {
      // Foreign keys keep their slots. Own keys belong wholly to the table, so
      // they are rewritten as one block in the table's order — where the first
      // own key sat, else at the end — and read back in that order: a key the
      // table adds must not trail the ones it kept, or its own URL would come
      // back spelled differently and miss its echo guard. An own key absent
      // from this write is dropped.
      const current = route.query;
      const merged = mergeUrlQueryRecord(writtenQuery(current), urlString, {
        ...recordOpts,
        isOwn,
      });
      const { query } = merged;
      for (const key of merged.own) written.add(key);
      withheld = merged.withheld.length
        ? {
            held: merged.withheld,
            lastSet: urlString,
            expectedOwn: urlQueryRecordToString(query, recordOpts),
          }
        : undefined;
      if (DEV) {
        for (const segment of merged.withheld) {
          const name = leadingKey(segment) || segment;
          if (warned.has(name)) continue;
          warned.add(name);
          console.warn(
            `[atscript-ui] useTableUrlQuery: "${name}" is in preserveKeys, so the table's own ` +
              `"${name}" filter is kept private and is not written to the URL.`,
          );
        }
      }
      write(current, query, navigate);
    },
  });
}
