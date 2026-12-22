import type { Unit } from "@atscript/ui-core/reactivity";
import { onBeforeUnmount, onMounted } from "vue";

/** Runs a unit that needs the elements of the calling component, while it is mounted. */
export function useMountedUnit(unit: Unit): void {
  let stop: (() => void) | undefined;
  onMounted(() => {
    stop = unit.start();
  });
  onBeforeUnmount(() => stop?.());
}
