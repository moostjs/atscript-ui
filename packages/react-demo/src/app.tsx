import type { ComponentType, ReactNode } from "react";

/** What a page gets: its address. */
export interface PageProps {
  search: string;
}

type Page = () => Promise<{ default: ComponentType<PageProps> }>;

const pages: Record<string, Page> = {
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
};

/** The page of an address, loaded: each is a chunk of its own. */
export async function pageOf({
  pathname,
  search,
}: Pick<URL, "pathname" | "search">): Promise<ReactNode> {
  const load = pages[pathname.replace(/\/$/, "")];
  if (!load) return <a href="/forms-demo">Forms demo</a>;
  const { default: Page } = await load();
  return <Page search={search} />;
}
