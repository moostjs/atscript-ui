import type { UrlQueryRecord } from "./url-query-record";

function decode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    // A lone `%` typed into the address.
    return text;
  }
}

/** The query string of an address, with or without its `?`, by key. */
export function parseSearch(search: string): UrlQueryRecord {
  const query: UrlQueryRecord = {};
  for (const part of search.replace(/^\?/, "").split("&")) {
    if (!part) continue;
    const text = part.replace(/\+/g, " ");
    const at = text.indexOf("=");
    const key = decode(at < 0 ? text : text.slice(0, at));
    const value = at < 0 ? null : decode(text.slice(at + 1));
    if (!Object.hasOwn(query, key)) query[key] = value;
    else query[key] = [query[key]!, value].flat();
  }
  return query;
}

const LEGIBLE: Readonly<Record<string, string>> = {
  "%20": "+",
  "%5B": "[",
  "%5D": "]",
  "%5E": "^",
  "%60": "`",
  "%7B": "{",
  "%7C": "|",
  "%7D": "}",
  "&": "%26",
  "#": "%23",
  "+": "%2B",
};

/** Only what an address cannot hold is encoded, so that `$sort=-name` stays legible; `>` is one of those (`total%3E%3D5`). */
const encode = (text: string) =>
  encodeURI(text).replace(/%20|%5B|%5D|%5E|%60|%7B|%7C|%7D|[&#+]/g, (part) => LEGIBLE[part]!);

/** The query string, with its `?`, for what {@link parseSearch} gives; empty when there is nothing. */
export function stringifySearch(query: UrlQueryRecord): string {
  const parts: string[] = [];
  for (const [name, value] of Object.entries(query)) {
    const key = encode(name).replace(/=/g, "%3D");
    for (const one of [value].flat()) parts.push(one === null ? key : `${key}=${encode(one)}`);
  }
  return parts.length > 0 ? `?${parts.join("&")}` : "";
}
