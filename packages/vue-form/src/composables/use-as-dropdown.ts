import { createDropdown } from "@atscript/ui-core/form";
import { onScopeDispose, type Ref } from "vue";

export function useAsDropdown(containerRef: Ref<HTMLElement | null>) {
  const dropdown = createDropdown(containerRef);
  onScopeDispose(dropdown.start());
  const { isOpen, toggle, close, select } = dropdown;
  return { isOpen, toggle, close, select };
}
