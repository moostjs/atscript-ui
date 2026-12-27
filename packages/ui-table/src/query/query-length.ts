import type { Uniquery } from "@uniqu/core";
import { buildUrl } from "@uniqu/url/builder";
import type { FieldFilters } from "../filters/filter-types";
import { stateToUrlQueryString, type UrlQueryDefaults, type UrlQueryStateLike } from "./url-query";

/**
 * How long the address of a request may be, with that of the page, which the browser sends along
 * (`Referer`): Node takes 16,384 characters for all headers, and the cookies are among them.
 */
export const MAX_QUERY_LENGTH = 13_000;

/** How long the table's part of the page's address may be. */
export const MAX_URL_LENGTH = 6_000;

/** How long `query` is in an address: a browser writes `'` and `é` as `%27` and `%C3%A9`. */
export const encodedLength = (query: string): number =>
  new URL(`http://a/?${query}`).search.length - 1;

/** How long the address of a request for `query` is, without its path. */
export const queryLength = (query: Uniquery): number => encodedLength(buildUrl(query));

/** What a server of Atscript DB takes of a query in the body of a `POST`. */
const MAX_BODY_CONDITIONS = 5_000;
const MAX_BODY_VALUES = 30_000;

/**
 * Whether a server that reads by `POST` (`TableDef.readsByPost`) takes `query`. It counts as the
 * server does: a list of values is one condition, and so is each day, which is a range.
 */
export function fitsBody({ filter, controls }: Uniquery): boolean {
  let conditions = 0;
  let values = 0;
  const count = (node: unknown): void => {
    if (Array.isArray(node)) for (const item of node) count(item);
    else if (typeof node === "object" && node !== null) {
      for (const [key, inner] of Object.entries(node)) {
        if (inner === undefined) continue;
        if (!key.startsWith("$")) conditions++;
        count(inner);
      }
    } else values++;
  };
  count(filter ?? {});
  count(controls ?? {});
  return conditions <= MAX_BODY_CONDITIONS && values <= MAX_BODY_VALUES;
}

/**
 * The query string of a table for the address of the page, as {@link stateToUrlQueryString}. What
 * would make it too long is left out: the longest filters, each as a whole (`leftOut`).
 */
export function urlQueryThatFits(
  state: UrlQueryStateLike,
  defaults: UrlQueryDefaults,
): { url: string; leftOut: FieldFilters } {
  let url = stateToUrlQueryString(state, defaults);
  const leftOut: FieldFilters = {};
  // Nothing of up to 2,000 characters is longer than 3 times that.
  if (url.length < MAX_URL_LENGTH / 3 || encodedLength(url) <= MAX_URL_LENGTH) {
    return { url, leftOut };
  }
  const filters = { ...state.filters };
  const lengthOf = (path: string) =>
    stateToUrlQueryString({ filters: { [path]: filters[path]! }, sorters: [] }, defaults).length;
  const longestFirst = Object.keys(filters)
    .map((path) => ({ path, length: lengthOf(path) }))
    .toSorted((a, b) => b.length - a.length);
  for (const { path } of longestFirst) {
    leftOut[path] = filters[path]!;
    delete filters[path];
    url = stateToUrlQueryString({ ...state, filters }, defaults);
    if (encodedLength(url) <= MAX_URL_LENGTH) break;
  }
  return { url, leftOut };
}
