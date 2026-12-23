import { splitUrlSegments } from "@uniqu/url";
import { parseSearch } from "./search-string";
import { urlQueryRecordToString } from "./url-query-record";

const sameParts = (a: string[], b: string[]) =>
  a.length === b.length && a.toSorted().join("&") === b.toSorted().join("&");

/** `flag=` is how `URLSearchParams` spells `flag`. */
const bare = (part: string) => part.replace(/=$/, "");

/**
 * Whether two query strings of an address say the same. Routers and `URLSearchParams` spell one
 * their own way: `%24sort` for `$sort`, `+` for a space, `flag=` for `flag`, the keys in another
 * order.
 * @internal
 */
export const sameSearch = (a: string, b: string): boolean =>
  a === b || sameParts(partsOfSearch(a), partsOfSearch(b));

const partsOfSearch = (search: string) =>
  urlQueryRecordToString(parseSearch(search)).split("&").map(bare);

/**
 * A table's query string as the table writes one. An app that keeps it by `URLSearchParams` hands
 * back `%24search=Item+123`, with a `+` for a space; in `$search=a+b`, the table's own, it is a plus.
 * @internal
 */
export const tableSpelling = (urlString: string): string =>
  urlString.includes("%24") && !urlString.includes("$")
    ? urlString.replaceAll("+", "%20")
    : urlString;

/**
 * {@link sameSearch} for the query strings of a table (`v-model:url-query`, `urlQuery`).
 * @internal
 */
export const sameUrlQuery = (a: string, b: string): boolean =>
  a === b || sameParts(partsOfUrlQuery(a), partsOfUrlQuery(b));

const partsOfUrlQuery = (urlString: string) =>
  splitUrlSegments(tableSpelling(urlString)).map((part) => bare(decode(part)));

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
