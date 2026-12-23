import { useLayoutEffect, useState } from "react";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useTracked } from "@atscript/react-form/reactivity";
import {
  createUrlQueryBridge,
  type UseTableUrlQueryOptions as UrlQueryBridgeOptions,
} from "@atscript/ui-core/table";
import { computed, shallowRef } from "@atscript/ui-core/reactivity";
import { parseSearch, stringifySearch, type UrlQueryRecord } from "@atscript/ui-table";
import { createEchoes } from "./echoes";
import { useLatest } from "./use-latest";

export interface UseTableUrlQueryOptions extends OrUndefined<UrlQueryBridgeOptions> {}

/** What a table needs of the app's router. */
export interface TableUrlQueryAdapter {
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
  adapter: TableUrlQueryAdapter,
  options: UseTableUrlQueryOptions = {},
): UseTableUrlQueryReturn {
  const { search } = adapter;
  const latest = useLatest({ adapter, options });
  const [bridge] = useState(() => createBridge(search, latest));
  useLayoutEffect(() => bridge.follow(search), [bridge, search]);
  return { urlQuery: useTracked(bridge.urlQuery), onUrlQueryChange: bridge.write };
}

function createBridge(
  first: string,
  latest: { readonly current: { adapter: TableUrlQueryAdapter; options: UseTableUrlQueryOptions } },
) {
  // What the table wrote counts at once: a router may take a moment to change the address.
  const current = shallowRef(first);
  let seen = first;
  const echoes = createEchoes<string>(Object.is);
  const query = computed(() => parseSearch(current.value));
  const go = (how: "replace" | "push") => (to: { query: UrlQueryRecord }) => {
    current.value = stringifySearch(to.query);
    echoes.sent(current.value);
    latest.current.adapter[how]?.(current.value);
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
      urlQuery.value = next;
    },
    /** The address is another one: Back, a link, or what was written here. */
    follow(next: string) {
      if (next === seen) return;
      seen = next;
      if (!echoes.isLate(next)) current.value = next;
    },
  };
}

function isPreserved(keys: UseTableUrlQueryOptions["preserveKeys"], key: string): boolean {
  if (!keys) return false;
  return typeof keys === "function" ? keys(key) : keys.includes(key);
}
