import type { ClientLike } from "@atscript/db-client";
import { getDefaultClientFactory } from "@atscript/ui";
import { linkKindOf } from "../link-kind";

/**
 * Goes where an action leads, for a plain click or a key (any other click is the browser's):
 * `goToPath` for a path of the app, the browser for any other address. A script is refused.
 */
export async function followLink(
  href: string,
  goToPath: () => unknown = () => loadPage(href),
): Promise<void> {
  const kind = linkKindOf(href);
  if (kind === "script") {
    throw new Error(`Refused to go to "${href}": it is a script, not an address.`);
  }
  await (kind === "path" ? goToPath() : loadPage(href));
}

function loadPage(href: string): void {
  const { location } = globalThis as { location?: Partial<Location> };
  if (!location?.assign) throw new Error(`Cannot go to "${href}": there is no browser.`);
  location.assign(href);
}

/**
 * Goes to a path as the client does for a `navigate` action: with its `navigate` option, else the
 * browser loads the page. The client has no method for a path that is no action of its table. A
 * table of the app's own rows has no client; the app-wide one knows the way.
 */
export function goToPath(client: ClientLike, href: string): unknown {
  const own = typeof client.action === "function" ? client : getDefaultClientFactory()("");
  const { _navigate: navigate } = own as { _navigate?: (href: string) => unknown };
  return navigate ? navigate(href) : loadPage(href);
}
