import {
  createNetworkWatch,
  isOffline,
  offlineRetry,
  retryNow,
  type OfflineRetry,
} from "@atscript/ui-core/table";
import { reactive, computed } from "vue";
import { useMountedUnit } from "./use-mounted-unit";

export interface NetworkStatus {
  /**
   * `false` when the browser says that there is no network, and after a request of a table that
   * nothing has answered, or a proxy with 502, 503 or 504; until the next answer, or until the browser
   * says that the network is back.
   */
  readonly online: boolean;
  /** Asks the server at once, for a button. Does nothing while {@link retry} is not `"ready"`. */
  readonly retryNow: () => void;
  /**
   * `"asking"` after `retryNow()`, then `"unanswered"` for some seconds when nothing has answered. Only
   * then it is `"ready"` again.
   */
  readonly retry: OfflineRetry;
}

/**
 * Whether the server can be reached: `useNetworkStatus().online`. Reactive; always `true` in a server
 * render.
 */
export function useNetworkStatus(): NetworkStatus {
  useMountedUnit(createNetworkWatch());
  return reactive({
    online: computed(() => !isOffline()),
    retryNow: () => void retryNow(),
    retry: computed(offlineRetry),
  });
}
