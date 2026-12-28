import { useUnit } from "@atscript/react-form/reactivity";
import {
  createNetworkWatch,
  isOffline,
  offlineRetry,
  retryNow,
  type OfflineRetry,
} from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import { useView } from "./plain";

export interface NetworkStatus {
  /**
   * `false` when the browser says that there is no network, and after a request of a table that
   * nothing has answered, or a proxy with 502, 503 or 504; until the next answer, or until the browser
   * says that the network is back.
   */
  online: boolean;
  /** Asks the server at once, for a button. Does nothing while {@link retry} is not `"ready"`. */
  retryNow: () => void;
  /**
   * `"asking"` after `retryNow()`, then `"unanswered"` for some seconds when nothing has answered. Only
   * then it is `"ready"` again.
   */
  retry: OfflineRetry;
}

const NOTHING = {};

/** Whether the server can be reached: `useNetworkStatus().online`. `true` in a server render. */
export function useNetworkStatus(): NetworkStatus {
  const status = useUnit(
    () => ({
      ...createNetworkWatch(),
      online: computed(() => !isOffline()),
      retryNow: () => void retryNow(),
      retry: computed(offlineRetry),
    }),
    NOTHING,
    [],
  );
  return useView(status);
}
