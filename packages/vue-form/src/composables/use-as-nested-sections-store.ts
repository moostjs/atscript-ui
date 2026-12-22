import { createNestedSectionsStore, type AsNestedSectionsStore } from "@atscript/ui-core/form";
import { inject, provide, type ComputedRef, type InjectionKey, type MaybeRefOrGetter } from "vue";

export type { AsNestedSectionsStore } from "@atscript/ui-core/form";

export const SECTIONS_STORE_KEY: InjectionKey<AsNestedSectionsStore> =
  Symbol("atui.nested-sections");

/**
 * AsForm provides a `Map<absolutePath, descendantErrorCount>` so each
 * AsObject can render its error-count badge in O(1) instead of scanning
 * all errors per-instance. Keyed by every dotted-path prefix that has at
 * least one error at-or-below it.
 */
export const DESCENDANT_ERROR_COUNTS_KEY: InjectionKey<ComputedRef<Map<string, number>>> = Symbol(
  "atui.descendant-error-counts",
);

/**
 * Create and provide a `AsNestedSectionsStore` to the current Vue subtree.
 * Called automatically by `<AsForm>`, but exposed for cases where you
 * want to scope a separate store (e.g. multiple independent forms in one
 * page that should keep their open/closed state independent, or to drive
 * page-level Expand-all / Collapse-all UI from above the form).
 *
 * `defaultOpen`: a section starts open when it appears — also one that appears later
 * (an added optional object, a switched variant).
 */
export function provideAsNestedSectionsStore(
  options: { defaultOpen?: MaybeRefOrGetter<boolean | undefined> } = {},
): AsNestedSectionsStore {
  const store = createNestedSectionsStore(options);
  provide(SECTIONS_STORE_KEY, store);
  return store;
}

/**
 * Inject the nested-sections store provided by an ancestor `<AsForm>`
 * (or by an explicit `provideAsNestedSectionsStore()` call). Returns
 * `undefined` if no store is in scope.
 */
export function useAsNestedSectionsStore(): AsNestedSectionsStore | undefined {
  return inject(SECTIONS_STORE_KEY, undefined);
}

/**
 * Inject the descendant-error-counts map provided by an ancestor
 * `<AsForm>`: `Map<absolutePath, errorCount>` keyed by every dotted-path
 * prefix that has at least one error at-or-below it. This is the same map
 * `AsObject` reads for its collapsible error badges — custom section
 * renderers (tabbed shells, side-nav layouts) use it to badge their own
 * section chrome and jump to the first errored section. Returns
 * `undefined` if no form is in scope.
 */
export function useAsDescendantErrorCounts(): ComputedRef<Map<string, number>> | undefined {
  return inject(DESCENDANT_ERROR_COUNTS_KEY, undefined);
}
