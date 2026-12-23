import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import { createCopyText } from "@atscript/ui-core/aooth";
import { computed } from "@atscript/ui-core/reactivity";

export interface UseAsCopyReturn {
  /** The text was copied, for a moment. */
  copied: boolean;
  error: string | undefined;
  copy: () => Promise<void>;
}

/** Copies `text` to the clipboard, and says for a moment that it did. */
export function useAsCopy(text: string): UseAsCopyReturn {
  const { t } = useAsUnitTexts();
  const create = (live: { text: string }) => {
    const unit = createCopyText(() => live.text, t);
    const { copied, error } = unit;
    return { ...unit, shown: computed(() => ({ copied: copied.value, error: error.value })) };
  };
  const { shown, copy } = useUnit(create, { text }, [t]);
  return { ...useTracked(shown), copy };
}
