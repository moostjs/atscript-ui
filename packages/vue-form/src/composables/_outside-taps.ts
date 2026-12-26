import { outsideTaps } from "@atscript/ui-core/form";
import { onBeforeUnmount, onMounted } from "vue";

/** A tap beside the popup of this component closes it, also in WebKit. */
export function useOutsideTaps(): void {
  let stop: (() => void) | undefined;
  onMounted(() => (stop = outsideTaps.start()));
  onBeforeUnmount(() => stop?.());
}
