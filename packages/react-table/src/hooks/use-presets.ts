import { useEffect, useState } from "react";
import type { OrUndefined } from "@atscript/react-form";
import { useAsUnitTexts } from "@atscript/react-form/locale";
import { useHydrating, useUnit } from "@atscript/react-form/reactivity";
import {
  createPresets,
  sharedAppPrefs,
  type UseAppPrefsOptions as AppPrefsOptions,
  type UseAppPrefsReturn,
  type UsePresetsOptions as PresetsOptions,
  type UsePresetsReturn,
} from "@atscript/ui-core/table";
import { useView, type Plain } from "./plain";
import { useRequiredPresetsApp } from "./presets-app";

export type { ActivePresetView } from "@atscript/ui-core/table";

export interface UseAppPrefsOptions extends OrUndefined<AppPrefsOptions> {}
export interface UsePresetsOptions extends OrUndefined<PresetsOptions> {}

/**
 * The preferences of the signed-in user in this app: appearance, language, time zone. They follow
 * the user to other browsers. All callers with the same `app` and `url` share them, and one
 * request.
 *
 * ```tsx
 * const { prefs, save } = useAppPrefs({ url: "/db/_presets" });
 * return <button onClick={() => save({ appearance: "dark" })}>Dark</button>;
 * ```
 */
export function useAppPrefs(options: UseAppPrefsOptions): Plain<UseAppPrefsReturn> {
  const app = useRequiredPresetsApp(options.app);
  const texts = useAsUnitTexts();
  const [prefs] = useState(() => sharedAppPrefs({ ...options, app }));
  // In no unit of this component: they stay when the first component that used them goes.
  useEffect(() => {
    prefs.bindTexts(texts);
    prefs.start();
  }, [prefs, texts]);
  const view = useView(prefs.handle);
  return useHydrating() ? { ...view, ...ON_A_SERVER } : view;
}

/** What a server says, which loads nothing. */
const ON_A_SERVER = { prefs: {}, loading: false, error: null, available: true };

/**
 * The presets of a table by themselves, without a table: for a page that lists them. Inside a
 * table, `useAsPresetPicker` has them with what is applied.
 */
export function usePresets(options: UsePresetsOptions): Plain<UsePresetsReturn> {
  const app = useRequiredPresetsApp(options.app);
  const texts = useAsUnitTexts();
  const presets = useUnit(() => createPresets({ ...options, app }, texts));
  return useView(presets.handle);
}
