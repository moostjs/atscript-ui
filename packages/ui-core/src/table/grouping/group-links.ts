import {
  DEV,
  encodedLength,
  groupUrlState,
  MAX_URL_LENGTH,
  stateToUrlQueryString,
  type UrlQueryStateLike,
} from "@atscript/ui-table";
import { isSafeLink } from "../../link-kind";
import { computed, type ComputedRef } from "../../reactivity";
import type { ReactiveTableState } from "../types";
import type { GroupRow } from "./groups";

/** What a function that makes the address of the page with the rows of a group gets. */
export interface GroupRowsPage {
  row: GroupRow;
  /** The rows as a query string: `country=DE&soldAt='2026-11'&$snapshot`. */
  query: string;
  /** The same as state, for a `prefix` or keys of your own: `stateToUrlQueryRecord(state, …)`. */
  state: UrlQueryStateLike;
}

/** The address of a page with a table that shows the rows of a group. */
export interface GroupRowsTarget {
  /**
   * The path of the page (`"/orders"`), to which the query is added, or a function that gives the
   * whole address. `undefined` from it: this group has no page.
   */
  href: string | ((page: GroupRowsPage) => string | null | undefined);
  /**
   * Whether the address says the `forceFilters` of the table, too. Everybody can read and change it
   * there. Default `false`: then the page needs the same `forceFilters`, or it shows more rows.
   */
  forceFilters?: boolean | undefined;
}

/** What of a click tells whether it is a plain one: an event of the DOM or of React. */
export interface LinkClick extends Pick<
  MouseEvent,
  "defaultPrevented" | "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "preventDefault"
> {}

/** The link of a group to the page with its rows. */
export interface GroupLink {
  /** What an `<a>` shows and the browser opens. */
  href: string;
  /**
   * A click on it: a plain one goes there as an action of the table does (the client's `navigate`),
   * any other is the browser's. Tells whether it was a plain one.
   */
  follow: (event: LinkClick) => boolean;
  /** Goes there, for a key or a control of your own. */
  go: () => void;
}

/** Between the path and an own query of the page, before its `#`. */
function withQuery(path: string, query: string): string {
  const [, page = "", hash = ""] = /^([^#]*)(#.*)?$/su.exec(path) ?? [];
  const mark = !page.includes("?") ? "?" : /[?&]$/u.test(page) ? "" : "&";
  return `${page}${mark}${query}${hash}`;
}

export type LinkOfGroup = (row: GroupRow, target: GroupRowsTarget) => GroupLink | undefined;

/**
 * The links of the groups of the last level to a page with their rows: another function as soon as
 * they can say something else.
 */
export function createGroupLinks(state: ReactiveTableState): ComputedRef<LinkOfGroup> {
  const { grouped } = state;
  /** What the address says of each group, until something of it changes. */
  const pages = computed(() => {
    const base: UrlQueryStateLike = {
      filters: state.filters.value,
      residualFilters: state.residualFilters.value,
      sorters: state.sorters.value,
      searchTerm: state.searchTerm.value,
      ignoreSorters: state.ignoreSortersWhenSearched.value,
    };
    const options = {
      columns: state.tableDef.value?.columns ?? [],
      clock: grouped.clock.value,
    };
    const forced = state.forceFilters.value;
    const known = new Map<string, Omit<GroupRowsPage, "row"> | undefined>();
    return ({ key, path }: GroupRow, isForced: boolean) => {
      const id = `${isForced} ${key}`;
      if (!known.has(id)) {
        const page = groupUrlState(base, path, { ...options, also: isForced ? forced : undefined });
        const query = page && stateToUrlQueryString(page, { defaultItemsPerPage: 1 });
        // A filter left out would show more rows than the group has.
        const fits = query !== undefined && encodedLength(query) <= MAX_URL_LENGTH;
        known.set(id, page && fits ? { query, state: page } : undefined);
      }
      return known.get(id);
    };
  });

  let isTold = false;
  function tellForced({ href, forceFilters }: GroupRowsTarget): void {
    if (!DEV || isTold || forceFilters !== undefined || typeof href === "function") return;
    if (!state.forceFilters.value) return;
    isTold = true;
    console.warn(
      `[atscript-ui] The links of the groups to ${href} do not say the \`forceFilters\` of the ` +
        "table. Give the table there the same ones and write `forceFilters: false` beside " +
        "`href`, or `true` to have them in the address.",
    );
  }

  type PageOf = typeof pages.value;
  function addressOf(pageOf: PageOf, row: GroupRow, target: GroupRowsTarget): string | undefined {
    const page = pageOf(row, target.forceFilters === true);
    if (!page) return undefined;
    tellForced(target);
    const { href } = target;
    const address =
      typeof href === "string"
        ? withQuery(href, page.query)
        : state.askApp("groupRows.href", () => href({ row, ...page }), undefined);
    return address && isSafeLink(address) ? address : undefined;
  }

  function linkOf(pageOf: PageOf, row: GroupRow, target: GroupRowsTarget): GroupLink | undefined {
    const address = addressOf(pageOf, row, target);
    if (!address) return undefined;
    const shown = state.resolveHref(address);
    if (!isSafeLink(shown)) return undefined;
    const go = () => grouped.goTo(address);
    return {
      href: shown,
      go,
      follow(event) {
        if (event.defaultPrevented || event.button) return false;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
        event.preventDefault();
        go();
        return true;
      },
    };
  }

  return computed(() => {
    const { value: pageOf } = pages;
    return (row, target) => linkOf(pageOf, row, target);
  });
}
