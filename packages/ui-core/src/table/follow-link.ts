import type { ClientLike } from "@atscript/db-client";
import { getDefaultClientFactory } from "@atscript/ui";
import { linkKindOf } from "../link-kind";

interface LinkWay {
  client: ClientLike;
  /** `state.resolveHref`: the address the link shows. */
  resolveHref: (href: string) => string;
  /** The client's own run of a `navigate` action of the server. */
  run?: () => Promise<unknown>;
}

/**
 * Goes where an action leads, for a plain click or a key (any other click is the browser's): a path
 * of the app goes to the client's `navigate` option as it is. Without one the browser loads what the
 * link shows, as it does for any other address. A script is refused.
 */
export async function followLink(href: string, way: LinkWay): Promise<void> {
  const kind = kindOf(href);
  if (kind === "path" && (await goToPath(href, way))) return;
  const { location } = globalThis as { location?: Partial<Location> };
  if (!location?.assign) throw new Error(`Cannot go to "${href}": there is no browser.`);
  const shown = way.resolveHref(href);
  kindOf(shown); // Refuses a script, too.
  location.assign(shown);
}

/** The kind of an address; throws for a script. */
function kindOf(href: string): "path" | "address" {
  const kind = linkKindOf(href);
  if (kind !== "script") return kind;
  throw new Error(`Refused to go to "${href}": it is a script, not an address.`);
}

/** `false` when the client has no `navigate` option: the browser loads the page. */
async function goToPath(href: string, { client, resolveHref, run }: LinkWay): Promise<boolean> {
  // A table of the app's own rows has no client; the app-wide one knows the way.
  const own = typeof client.action === "function" ? client : getDefaultClientFactory()("");
  const { _navigate: navigate } = own as { _navigate?: (href: string) => unknown };
  // A client that is no `Client` may have a router of its own.
  const isItsOwn = navigate || !("_navigate" in own);
  if (run && (isItsOwn || resolveHref(href) === href)) await run();
  else if (navigate) await navigate(href);
  else return false;
  return true;
}
