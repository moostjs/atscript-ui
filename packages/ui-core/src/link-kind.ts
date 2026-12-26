/** Any scheme or host in a target replaces this one. Not `http:`: `http:home` would keep its host. */
const NO_ADDRESS = "ws://path.invalid";

/** What a target is: a `path` of the app, a `script`, or an `address`, which the browser loads. */
export function linkKindOf(target: string): "path" | "script" | "address" {
  try {
    const url = new URL(target, NO_ADDRESS);
    if (url.protocol === "javascript:") return "script";
    return url.host === "path.invalid" ? "path" : "address";
  } catch {
    // A path always parses: this is an address with a mistake in its host.
    return "address";
  }
}

const ADDRESSES = new Set(["http:", "https:", "mailto:", "tel:"]);

/**
 * Whether a link may show `target`: a path of the app, a page of the web, a mail or a phone number;
 * never a script, nor data that a browser would open as a page.
 */
export function isSafeLink(target: string): boolean {
  const kind = linkKindOf(target);
  if (kind !== "address") return kind === "path";
  try {
    const { protocol } = new URL(target, NO_ADDRESS);
    return ADDRESSES.has(protocol) || protocol === "ws:"; // `//host`: the protocol of the page
  } catch {
    return false;
  }
}
