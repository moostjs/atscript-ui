import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { createBrowserRouter, matchRoutes, RouterProvider } from "react-router";
import { AsLocaleProvider, type AsServedTexts } from "@atscript/react-form";
import { setRouterNavigate } from "@atscript/vue-demo/src/client/api/client-factory";
import { routes } from "./app";
import { setup } from "./setup";
import "@unocss/reset/tailwind.css";
import "virtual:uno.css";
import "@atscript/vue-demo/src/styles/app.css";

setup();

// The page of the address is there before the first render, as it was on the server.
for (const { route } of matchRoutes(routes, window.location) ?? []) {
  if (typeof route.lazy === "function") {
    Object.assign(route, await route.lazy(), { lazy: undefined });
  }
}
const router = createBrowserRouter(routes);
setRouterNavigate((url) => router.navigate(url));

const state = (window as { __SSR_STATE__?: { asTexts?: AsServedTexts } }).__SSR_STATE__;
hydrateRoot(
  document.querySelector("#app")!,
  <StrictMode>
    <AsLocaleProvider served={state?.asTexts}>
      <RouterProvider router={router} />
    </AsLocaleProvider>
  </StrictMode>,
);
