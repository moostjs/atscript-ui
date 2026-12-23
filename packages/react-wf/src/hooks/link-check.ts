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
    const { initialToken: link, persistToken, persistTokenKey, onLinkUsed, name } = options;
    if (persistToken !== "session" || !link) return;
    const { pathname, href, search } = window.location;
    if (persistTokenKey === undefined && has(pathname, link)) {
      console.error(
        "[react-wf] `persistToken` saves the run under the path of the page, and the token of the " +
          "link is in that path. Without the token the page would not find the run again. Name it " +
          `yourself: \`persistTokenKey: "wf:${name}"\`.`,
      );
    }
    const removed = new URLSearchParams(search).get(options.tokenName ?? "wfs") === link;
    if (!onLinkUsed && !removed && has(href, link)) {
      console.error(
        "[react-wf] `persistToken` keeps the token out of the address, but the one of the link " +
          "stays there. Remove it with your router when the server has answered it: " +
          '`onLinkUsed: () => navigate("/invite", { replace: true })`.',
      );
    }
  };
}

const has = (address: string, token: string) =>
  address.includes(token) || address.includes(encodeURIComponent(token));
