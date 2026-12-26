import {
  sharedAppPrefs,
  type UseAppPrefsOptions,
  type UseAppPrefsReturn,
} from "@atscript/ui-core/table";
import { injectAsTexts } from "@atscript/vue-form/locale";
import { getCurrentInstance, onMounted } from "vue";

import { injectPresetsApp } from "./as-presets-app";

export {
  disposeAppPrefs,
  type UseAppPrefsOptions,
  type UseAppPrefsReturn,
} from "@atscript/ui-core/table";

/**
 * Public dev-facing composable for app-wide user preferences. Independent
 * of presets / tables — devs can use it on any settings surface to read
 * and write `appearance`, `language`, `density`, `customJson` etc. for
 * `(currentUser, app)`.
 *
 * Multiple calls with the same `(app, url)` share one underlying instance,
 * so duplicate widgets (sidebar + page header + /preferences) make a single
 * `/query?type=appConf` request total.
 *
 * @example
 * ```ts
 * const { prefs, save } = useAppPrefs({ url: "/db/_presets" })
 * // prefs.value.appearance is reactive in templates
 * await save({ appearance: "dark" })
 * ```
 */
export function useAppPrefs(opts: UseAppPrefsOptions): UseAppPrefsReturn {
  const prefs = sharedAppPrefs({ ...opts, app: injectPresetsApp(opts.app) });
  // Browser only: on a server the shared instance outlives the request, and binding
  // would keep that request's texts (and its locale) for the process.
  const ownTexts = typeof window !== "undefined" ? injectAsTexts() : null;
  if (ownTexts) prefs.bindTexts(ownTexts);
  // Over the HTML of a server the first render has nothing yet, as there: it would differ with the
  // cached ones. The element is there before the component only while it hydrates.
  if (getCurrentInstance()?.vnode.el) onMounted(() => void prefs.start());
  else prefs.start();
  return prefs.handle;
}
