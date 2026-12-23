import { StrictMode } from "react";
import { renderToString } from "react-dom/server";
import { createStaticHandler, createStaticRouter, StaticRouterProvider } from "react-router";
import { AsLocaleProvider, getAsServedTexts } from "@atscript/react-form";
import { routes } from "./app";
import { setup } from "./setup";

setup();

const pages = createStaticHandler(routes);

export async function render(url: string) {
  const page = await pages.query(new Request(new URL(url, "http://localhost")));
  // Only a loader or an action answers for itself, and no page has one.
  if (page instanceof Response) throw new Error(`${url}: ${page.status}`);
  const context = {};
  const html = renderToString(
    <StrictMode>
      <AsLocaleProvider ssrContext={context}>
        <StaticRouterProvider
          router={createStaticRouter(pages.dataRoutes, page)}
          context={page}
          hydrate={false}
        />
      </AsLocaleProvider>
    </StrictMode>,
  );
  const state = { asTexts: getAsServedTexts(context) };
  // It goes into a <script>: no text may close that.
  return { html, state: JSON.stringify(state).replace(/</g, "\\u003c") };
}
