import type { UiT } from "@atscript/ui";
import { ref, type Ref, type Unit } from "../reactivity";

/** A copy button's state; stopped, it shows no answer of a copy still running. */
export interface CopyText extends Unit {
  /** The text was copied, for a moment. */
  copied: Ref<boolean>;
  error: Ref<string | undefined>;
  copy: () => Promise<void>;
}

const COPIED_MS = 1500;

export function createCopyText(text: () => string, t: UiT): CopyText {
  const copied = ref(false);
  const error = ref<string>();
  let revertTimer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  function settle() {
    clearTimeout(revertTimer);
    revertTimer = undefined;
    copied.value = false;
  }

  async function copy() {
    try {
      // no clipboard (an insecure page): fails like a refused write
      await navigator.clipboard.writeText(text());
      if (stopped) return;
      settle();
      error.value = undefined;
      copied.value = true;
      revertTimer = setTimeout(settle, COPIED_MS);
    } catch {
      if (stopped) return;
      // Concurrent / failed write: the UI never shows "Copied" next to the error.
      settle();
      error.value = t("UI_AOOTH_COPY_FAILED");
    }
  }

  return {
    copied,
    error,
    copy,
    start() {
      stopped = false;
      return () => {
        stopped = true;
        settle();
      };
    },
  };
}
