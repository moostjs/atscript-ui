import type { ComponentType } from "react";
import { useLocation, type RouteObject } from "react-router";

/** What a page gets: its address. */
export interface PageProps {
  search: string;
}

type Page = () => Promise<{ default: ComponentType<PageProps> }>;

/** The pages for who has signed in, with the navigation around them. */
const shellPages: Record<string, Page> = {
  "/": () => import("./pages/dashboard"),
  "/preferences": () => import("./pages/preferences"),
  "/preset-twins": () => import("./pages/preset-twins"),
  "/own-actions": () => import("./pages/own-actions"),
  "/own-table": () => import("./pages/own-table"),
  "/chart-order": () => import("./pages/chart-order"),
  "/sales": () => import("./pages/sales"),
  "/sales-browser": () => import("./pages/sales"),
  "/sales-fold/:visible?": () => import("./pages/sales"),
  "/profile": () => import("./pages/profile"),
  "/profile/change-password": () => import("./pages/change-password"),
  "/users/invite": () => import("./pages/invite-admin"),
  "/:table": () => import("./pages/table"),
  "/:table/:id/edit": () => import("./pages/edit-row"),
};

const pages: Record<string, Page> = {
  "/login": () => import("./pages/login"),
  "/register": () => import("./pages/register"),
  // Without the token: the page drops the link from the address once the server has answered it.
  "/invite/:token?": () => import("./pages/invite-accept"),
  "/own-rows": () => import("./pages/own-rows"),
  "/own-window": () => import("./pages/own-window"),
  "/forms-demo": () => import("./pages/hub"),
  "/forms-demo/adornments": () => import("./pages/adornments"),
  "/forms-demo/alt-actions": () => import("./pages/alt-actions"),
  "/forms-demo/aooth-components": () => import("./pages/aooth-components"),
  "/forms-demo/array-showcase": () => import("./pages/array-showcase"),
  "/forms-demo/card-wrapped": () => import("./pages/card-wrapped"),
  "/forms-demo/change-tracking": () => import("./pages/change-tracking"),
  "/forms-demo/custom-components": () => import("./pages/custom-components"),
  "/forms-demo/dates": () => import("./pages/dates"),
  "/forms-demo/dynamic-form": () => import("./pages/dynamic-form"),
  "/forms-demo/error-dismissal": () => import("./pages/error-dismissal"),
  "/forms-demo/grid-layout": () => import("./pages/grid-layout"),
  "/forms-demo/list-button": () => import("./pages/list-button"),
  "/forms-demo/measurements": () => import("./pages/measurements"),
  "/forms-demo/measurements-optional": () => import("./pages/measurements-optional"),
  "/forms-demo/nested-collapsible": () => import("./pages/nested-collapsible"),
  "/forms-demo/nested-optionals": () => import("./pages/nested-optionals"),
  "/forms-demo/optional-fields": () => import("./pages/optional-fields"),
  "/forms-demo/own-components": () => import("./pages/own-components"),
  "/forms-demo/tuples": () => import("./pages/tuples"),
  "/forms-demo/unions": () => import("./pages/unions"),
  "/forms-demo/value-help": () => import("./pages/value-help"),
  "/wf-demo": () => import("./pages/wf-demo/hub"),
  "/wf-demo/finish-aborted": () => import("./pages/wf-demo/finish-aborted"),
  "/wf-demo/finish-auto": () => import("./pages/wf-demo/finish-auto"),
  "/wf-demo/finish-data": () => import("./pages/wf-demo/finish-data"),
  "/wf-demo/finish-immediate": () => import("./pages/wf-demo/finish-immediate"),
  "/wf-demo/finish-manual": () => import("./pages/wf-demo/finish-manual"),
  "/wf-demo/finish-message": () => import("./pages/wf-demo/finish-message"),
  "/wf-demo/multi-step": () => import("./pages/wf-demo/multi-step"),
  "/wf-demo/outlet-pause": () => import("./pages/wf-demo/outlet-pause"),
  "/wf-demo/own-components": () => import("./pages/wf-demo/own-components"),
  "/wf-demo/passkey-refused": () => import("./pages/wf-demo/passkey-refused"),
  "/wf-demo/qr-and-copy": () => import("./pages/wf-demo/qr-and-copy"),
  "/wf-demo/validation-errors": () => import("./pages/wf-demo/validation-errors"),
};

function Routed({ page: Page }: { page: ComponentType<PageProps> }) {
  return <Page search={useLocation().search} />;
}

/** Each page is a chunk of its own. */
const routesOf = (of: Record<string, Page>): RouteObject[] =>
  Object.entries(of).map(([path, load]) => ({
    path,
    lazy: async () => {
      const { default: Page } = await load();
      return { element: <Routed page={Page} /> };
    },
  }));

export const routes: RouteObject[] = [
  {
    // With the tables, which the pages of the forms do not load.
    lazy: async () => ({ Component: (await import("./components/app-shell")).default }),
    children: routesOf(shellPages),
  },
  ...routesOf(pages),
];
