import {
  createUrlQueryBridge,
  type TableUrlQueryRoute,
  type TableUrlQueryRouter,
  type UseTableUrlQueryOptions,
} from "@atscript/ui-core/table";
import type { WritableComputedRef } from "vue";

export type {
  TableUrlQueryRoute,
  TableUrlQueryRouter,
  UseTableUrlQueryOptions,
} from "@atscript/ui-core/table";

/**
 * Bridge `<AsTableRoot v-model:url-query>` to a router. Takes the structural
 * {@link TableUrlQueryRoute} / {@link TableUrlQueryRouter} slices, so
 * `@atscript/vue-table` imports nothing from `vue-router`: consumers pass
 * their already-resolved `useRoute()` and `useRouter()` instances.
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
 *
 * Without a `prefix` the bridge cannot tell a plain `field=value` filter from
 * a page-owned flag of the same shape: the table reads every unprefixed key,
 * so a host key that is also a column path becomes a user filter. Pass
 * `preserveKeys` to fence such host keys off (or `prefix` to namespace the
 * table, which changes its URLs), and `prefix` when a route carries two
 * tables.
 *
 * @example
 * ```vue
 * <script setup>
 * import { useRoute, useRouter } from 'vue-router';
 * import { useTableUrlQuery } from '@atscript/vue-table';
 * const urlQuery = useTableUrlQuery(useRoute(), useRouter());
 * // Two tables on one route:
 * // const left = useTableUrlQuery(useRoute(), useRouter(), { prefix: 'a' });
 * // const right = useTableUrlQuery(useRoute(), useRouter(), { prefix: 'b' });
 * </script>
 * <template>
 *   <AsTableRoot v-model:url-query="urlQuery" url="/db/products" .../>
 * </template>
 * ```
 */
export function useTableUrlQuery(
  route: TableUrlQueryRoute,
  router: TableUrlQueryRouter,
  opts: UseTableUrlQueryOptions = {},
): WritableComputedRef<string> {
  return createUrlQueryBridge(route, router, opts);
}
