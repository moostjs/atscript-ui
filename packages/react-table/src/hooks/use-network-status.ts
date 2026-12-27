import { useUnit } from "@atscript/react-form/reactivity";
import { createNetworkWatch, isOffline } from "@atscript/ui-core/table";
import { computed } from "@atscript/ui-core/reactivity";
import { useView } from "./plain";

export interface NetworkStatus {
  /**
   * `false` when the browser says that there is no network, and after a request of a table that
   * nothing has answered; until the next answer, or until the browser says that the network is back.
   */
  online: boolean;
}

const NOTHING = {};

/** Whether the server can be reached: `useNetworkStatus().online`. `true` in a server render. */
export function useNetworkStatus(): NetworkStatus {
  const status = useUnit(
    () => ({ ...createNetworkWatch(), online: computed(() => !isOffline()) }),
    NOTHING,
    [],
  );
  return useView(status);
}
