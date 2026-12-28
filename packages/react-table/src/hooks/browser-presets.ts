import { browserPresets as createBrowserPresets } from "@atscript/ui-core/table";
import type { PresetStore } from "@atscript/ui-table";

export {
  moveBrowserPresets,
  type MoveBrowserPresetsOptions,
  type MovedPresets,
} from "@atscript/ui-core/table";

export interface BrowserPresetsOptions {
  /**
   * Whose presets: the id of the signed-in user, on a device that several people use. There are
   * none while it is `undefined`. Without this option all users of the browser share them. The
   * table gets the id as its `key` too: `preset` is read once.
   */
  user?: string | undefined;
  /** How many presets a table may have. Default 50. */
  limit?: number | undefined;
}

/**
 * Keeps the presets of a table in this browser (`localStorage`), for an app without an endpoint for
 * them: `preset={{ store: browserPresets(), tableKey: "orders" }}`. The other tabs follow.
 */
export const browserPresets: (options?: BrowserPresetsOptions) => PresetStore =
  createBrowserPresets;
