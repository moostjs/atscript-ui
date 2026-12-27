import { offlineInfo } from "@atscript/db-client";

/**
 * When the server gave this answer, if it now comes from the device and not from the server, in
 * milliseconds; `undefined` for an answer of the server. The one place that knows of a store on the
 * device: `createOfflineStore()` of `@atscript/db-client/offline`, which marks its answers. Asked of
 * the answer itself: a copy has no mark.
 */
export const deviceTimeOf = (answer: unknown): number | undefined => offlineInfo(answer)?.fetchedAt;
