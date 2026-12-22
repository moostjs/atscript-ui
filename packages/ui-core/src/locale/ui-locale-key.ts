import { onUiLocaleChange, type UiTexts } from "@atscript/ui";
import { shallowRef, watch, type ShallowRef, type Unit } from "../reactivity";

/** The app's current UI locale as a ref, followed while started. */
export interface UiLocaleKey extends Unit {
  key: ShallowRef<string | undefined>;
}

/** Follows the locale of `texts` and `setUiLocale` (which is not reactive). */
export function createUiLocaleKey(texts: Pick<UiTexts, "locale">): UiLocaleKey {
  const key = shallowRef(texts.locale());
  const sync = () => {
    key.value = texts.locale();
  };
  return {
    key,
    start() {
      sync();
      const unwatch = watch(() => texts.locale(), sync);
      // The global locale belongs to a browser's one user: a server never follows it.
      const unlisten = typeof window === "undefined" ? undefined : onUiLocaleChange(sync);
      return () => {
        unwatch();
        unlisten?.();
      };
    },
  };
}
