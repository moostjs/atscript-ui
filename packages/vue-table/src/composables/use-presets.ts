import {
  createPresets,
  type UsePresetsOptions,
  type UsePresetsReturn,
} from "@atscript/ui-core/table";
import { useAsTexts } from "@atscript/vue-form/locale";
import { getCurrentScope, onScopeDispose } from "vue";

import { injectPresetsApp } from "./as-presets-app";

export type {
  ActivePresetView,
  UsePresetsOptions,
  UsePresetsReturn,
} from "@atscript/ui-core/table";

/**
 * Public dev-facing composable for table presets. Powers `<AsPresetPicker>`
 * internally and is exported for devs who want to wire bespoke surfaces.
 *
 * Stateful: holds reactive `presets` / `userConf` / `capabilities` and
 * supports optimistic mutators that re-list after each successful write.
 *
 * Once the app binds the viewer with `setMetaCacheIdentity()`, loads go
 * through the browser session cache of `@atscript/ui-table`: a re-mount
 * applies the cached rows synchronously (no request inside the max age,
 * a background revalidation after it), capabilities load once per session,
 * and a write here updates every other mounted consumer of the same
 * `(url, app, tableKey)` — in this tab directly, in other tabs through a
 * `BroadcastChannel`.
 *
 * Active-preset selection (`activePresetId`) is **owned by the caller** —
 * the composable provides the ref but doesn't auto-resolve it on mount;
 * that's the table-state's responsibility (Slice 4) since it depends on
 * `userConf.defaultPresetId` resolution + Standard fallback.
 */
export function usePresets(opts: UsePresetsOptions): UsePresetsReturn {
  const presets = createPresets({ ...opts, app: injectPresetsApp(opts.app) }, useAsTexts());
  const stop = presets.start();
  // Only with a scope to unsubscribe on: a scope-less subscription would leak.
  if (getCurrentScope()) onScopeDispose(stop);
  else stop();
  return presets.handle;
}
