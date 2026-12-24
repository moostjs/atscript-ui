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
