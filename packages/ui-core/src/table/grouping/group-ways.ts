import type { RowActionsColumnPlacement } from "../types";
import type { GroupLink, GroupRowsTarget, LinkOfGroup } from "./group-links";
import type { GroupRow } from "./groups";

/**
 * Where a group of the last level leads (`groupRows` of `<AsAnalyticalTable>`):
 *
 * - `"dialog"`: a dialog with its rows
 * - `"page"`: a page of the app, by a link with the group in its address (`href`)
 * - `null`: nowhere; the app is told alone
 */
export type GroupRowsSetting =
  | "dialog"
  | ({
      open: "dialog";
      rowActionsColumn?: RowActionsColumnPlacement | undefined;
    } & Partial<GroupRowsTarget>)
  | ({ open: "page" } & GroupRowsTarget)
  | null;

/** What a click on a group of the last level does. */
export interface GroupWay {
  /** `"app"`: it is told, and nothing else happens. `undefined`: there is nothing to open. */
  opens: "dialog" | "page" | "app" | undefined;
  /** To the page with its rows, when the setting names one and an address can say this group. */
  link: GroupLink | undefined;
}

export interface GroupWayOptions {
  setting: GroupRowsSetting | undefined;
  linkOf: LinkOfGroup;
  /** `controls.groupRowsDialog` is not turned off. */
  hasDialog: boolean;
  /** The app hears of it (`open-rows`, `onOpenRows`). */
  hasListener: boolean;
}

/** The setting without its short form. */
export function groupRowsSettings(setting: GroupRowsSetting | undefined) {
  return typeof setting === "string" || setting === undefined
    ? { open: setting ?? ("dialog" as const) }
    : setting;
}

/** Without a page for just this group, its dialog has the rows. */
export function groupWayOf(row: GroupRow, options: GroupWayOptions): GroupWay {
  const { linkOf, hasDialog, hasListener } = options;
  const setting = groupRowsSettings(options.setting);
  const { href, forceFilters } = (setting ?? {}) as Partial<GroupRowsTarget>;
  const link = href === undefined ? undefined : linkOf(row, { href, forceFilters });
  if (setting?.open === "page" && link) return { opens: "page", link };
  if (setting && hasDialog) return { opens: "dialog", link };
  return { opens: hasListener ? "app" : undefined, link };
}
