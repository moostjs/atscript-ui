import { createDropdown } from "@atscript/ui-core/form";
import { onBeforeUnmount, type Ref } from "vue";

export function useAsDropdown(containerRef: Ref<HTMLElement | null>) {
  const dropdown = createDropdown(containerRef);
  onBeforeUnmount(dropdown.start());
  const { isOpen, toggle, close, select } = dropdown;
  return { isOpen, toggle, close, select };
}
