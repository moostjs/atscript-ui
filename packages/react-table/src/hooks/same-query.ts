import { parseSearch, urlQueryRecordToString } from "@atscript/ui-table";

/**
 * Whether two query strings say the same. Routers and `URLSearchParams` spell one their own way:
 * `%24sort` for `$sort`, `+` for a space, `flag=` for `flag`, the keys in another order.
 */
export const sameQuery = (a: string, b: string): boolean => a === b || partsOf(a) === partsOf(b);

const partsOf = (search: string) =>
  urlQueryRecordToString(parseSearch(search))
    .split("&")
    .map((part) => part.replace(/=$/, ""))
    .toSorted()
    .join("&");
