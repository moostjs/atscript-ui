import { createSection } from "@atscript/ui-core/form";
import { computed } from "@atscript/ui-core/reactivity";
import { useMaybeFormContext } from "./context";
import { useTracked, useUnit } from "./use-tracked";

export interface UseAsSectionOptions {
  /** Where the section is in the form's data: its key among the open sections. */
  path: string;
  /** `useAsLevel()`; the form itself (0) starts open, and is not among the open sections. */
  level: number;
  /** Starts open. Default: what the form says (`defaultOpenSections`). */
  defaultOpen?: boolean | undefined;
}

export interface UseAsSectionReturn {
  isOpen: boolean;
  setOpen: (open: boolean) => void;
  /** How many errors are inside. */
  errorCount: number;
}

/**
 * A section of the form that opens and closes: a refused submit opens it when an error is inside,
 * "Expand all" reaches it, and a row of an array takes its state along when it moves.
 */
export function useAsSection({
  path,
  level,
  defaultOpen,
}: UseAsSectionOptions): UseAsSectionReturn {
  const form = useMaybeFormContext()?.form;
  const create = (live: UseAsSectionOptions) => {
    const made = createSection(live, form?.sections, form?.descendantErrorCounts);
    const shown = computed(() => ({
      isOpen: made.isOpen.value,
      errorCount: made.errorCount.value,
    }));
    return { ...made, shown };
  };
  const section = useUnit(create, { path, level, defaultOpen }, [form]);
  return { ...useTracked(section.shown), setOpen: section.setOpen };
}
