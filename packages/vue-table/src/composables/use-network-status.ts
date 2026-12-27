import { createNetworkWatch, isOffline } from "@atscript/ui-core/table";
import { reactive, computed } from "vue";
import { useMountedUnit } from "./use-mounted-unit";

export interface NetworkStatus {
  /**
   * `false` when the browser says that there is no network, and after a request of a table that
   * nothing has answered; until the next answer, or until the browser says that the network is back.
   */
  readonly online: boolean;
}

/**
 * Whether the server can be reached: `useNetworkStatus().online`. Reactive; always `true` in a server
 * render.
 */
export function useNetworkStatus(): NetworkStatus {
  useMountedUnit(createNetworkWatch());
  return reactive({ online: computed(() => !isOffline()) });
}
