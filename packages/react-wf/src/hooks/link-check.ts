import { DEV } from "@atscript/ui";
import type { UseWfFormOptions } from "@atscript/ui-core/wf";

/**
 * In development: an error, once, for `persistToken` with a link that this page cannot let go of.
 * There is no way to ask React for the app's router, so the app has to say what a page is and how
 * the link leaves its address.
 */
export function createLinkCheck(options: UseWfFormOptions): () => void {
  let checked = false;
  return () => {
    if (!DEV || checked) return;
    checked = true;
    const { persistToken, persistTokenKey, onLinkUsed, name, tokenTransport } = options;
    const { pathname, href, search } = window.location;
    const inQuery = new URLSearchParams(search).get(options.tokenName ?? "wfs");
    const link = options.initialToken ?? (tokenTransport === "query" ? inQuery : undefined);
    if (persistToken !== "session" || !link) return;
    if (persistTokenKey === undefined && has(pathname, link)) {
      console.error(
        "[atscript-ui] `persistToken` saves the run under the path of the page, and the token of the " +
          "link is in that path. Without the token the page would not find the run again. Name it " +
          `yourself: \`persistTokenKey: "wf:${name}"\`.`,
      );
    }
    if (!onLinkUsed && has(href, link)) {
      console.error(
        "[atscript-ui] `persistToken` keeps the token out of the address, but your router has the " +
          "one of the link there. Remove it with the router when the server has answered it: " +
          '`onLinkUsed: () => navigate("/invite", { replace: true })`.',
      );
    }
  };
}

const has = (address: string, token: string) =>
  address.includes(token) || address.includes(encodeURIComponent(token));
