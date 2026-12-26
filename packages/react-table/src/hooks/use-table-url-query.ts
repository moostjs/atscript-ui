import { useLayoutEffect, useState } from "react";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useTracked } from "@atscript/react-form/reactivity";
import {
  createEchoes,
  createUrlQueryBridge,
  ECHO_MS,
  type UseTableUrlQueryOptions as UrlQueryBridgeOptions,
} from "@atscript/ui-core/table";
import { computed, shallowRef } from "@atscript/ui-core/reactivity";
import { parseSearch, sameSearch, stringifySearch, type UrlQueryRecord } from "@atscript/ui-table";
import { useLatest } from "./use-latest";

export interface UseTableUrlQueryOptions extends OrUndefined<UrlQueryBridgeOptions> {}

/** What a table needs of the app's router. */
export interface AsTableUrlQueryAdapter {
  /** The query string of the address, as it is while rendering: `?status=active`. */
  search: string;
  /** Changes the query string, without a new entry in the history. */
  replace: (search: string) => void;
  /** The same with a new entry: for `mode: "push"`. */
  push?: (search: string) => void;
}

export interface UseTableUrlQueryReturn {
  urlQuery: string;
  onUrlQueryChange: (query: string) => void;
}

/**
 * Keeps a table's filters, sorters, page and search text in the address, so that a link, a reload
 * and Back restore them. Other keys of the address stay as they are.
 *
 * With React Router:
 *
 * ```tsx
 * const { search, hash } = useLocation();
 * const navigate = useNavigate();
 * const urlQuery = useTableUrlQuery({
 *   search,
 *   replace: (search) => navigate({ search, hash }, { replace: true }),
 * });
 * return <AsTableRoot url="/db/products" {...urlQuery}>…</AsTableRoot>;
 * ```
 *
 * `options.prefix` for two tables on one page; `options.preserveKeys` for keys of your own that
 * are also columns.
 */
export function useTableUrlQuery(
  adapter: AsTableUrlQueryAdapter,
  options: UseTableUrlQueryOptions = {},
): UseTableUrlQueryReturn {
  const { search } = adapter;
  const latest = useLatest({ adapter, options });
  const [bridge] = useState(() => createBridge(search, latest));
  useLayoutEffect(() => bridge.join(), [bridge]);
  useLayoutEffect(() => bridge.follow(search), [bridge, search]);
  return { urlQuery: useTracked(bridge.urlQuery), onUrlQueryChange: bridge.write };
}

/** A hook on the page, for the others. */
interface OtherTable {
  /** The address as the app's router has it. */
  seen: () => string;
  /** Another table writes this one. */
  hear: (search: string) => void;
}

const onThePage = new Set<OtherTable>();

function createBridge(
  first: string,
  latest: {
    readonly current: { adapter: AsTableUrlQueryAdapter; options: UseTableUrlQueryOptions };
  },
) {
  // What the table wrote counts at once: a router may take a moment to change the address.
  const current = shallowRef(first);
  let seen = first;
  // What another table wrote meanwhile: what this one writes has to keep it.
  let written: { search: string; at: number } | undefined;
  let echoes = createEchoes(sameSearch);
  const query = computed(() => parseSearch(current.value));
  const self: OtherTable = {
    seen: () => seen,
    hear(search) {
      written = { search, at: Date.now() };
      echoes.sent(search);
    },
  };
  /**
   * Back or Forward ends what is on its way. The router may never render the address that was
   * written just before, and `follow` hears of no change then.
   */
  const onBack = () => {
    echoes = createEchoes(sameSearch);
    written = undefined;
    if (!sameSearch(seen, current.value)) current.value = seen;
  };
  const go = (how: "replace" | "push") => (to: { query: UrlQueryRecord }) => {
    const search = stringifySearch(to.query);
    current.value = search;
    written = undefined;
    echoes.sent(search);
    for (const other of onThePage) {
      if (other !== self && other.seen() === seen) other.hear(search);
    }
    latest.current.adapter[how]?.(search);
  };
  const { adapter, options } = latest.current;
  const route = {
    get query() {
      return query.value;
    },
  };
  const urlQuery = createUrlQueryBridge(
    route,
    { replace: go("replace"), push: adapter.push && go("push") },
    {
      ...options,
      preserveKeys:
        options.preserveKeys && ((key) => isPreserved(latest.current.options.preserveKeys, key)),
    },
  );
  return {
    urlQuery,
    write: (next: string) => {
      if (written && written.at >= Date.now() - ECHO_MS) current.value = written.search;
      urlQuery.value = next;
    },
    /** The address is another one: Back, a link, or what was written here. */
    follow(next: string) {
      if (next === seen) return;
      seen = next;
      if (echoes.isLate(next)) return;
      written = undefined;
      // The router may spell it its own way: the table keeps the one it knows.
      if (!sameSearch(next, current.value)) current.value = next;
    },
    join() {
      onThePage.add(self);
      window.addEventListener("popstate", onBack);
      return () => {
        onThePage.delete(self);
        window.removeEventListener("popstate", onBack);
      };
    },
  };
}

function isPreserved(keys: UseTableUrlQueryOptions["preserveKeys"], key: string): boolean {
  if (!keys) return false;
  return typeof keys === "function" ? keys(key) : keys.includes(key);
}
