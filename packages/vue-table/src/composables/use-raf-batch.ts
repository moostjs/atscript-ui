import { createRafBatch } from "@atscript/ui-core/table";
import { onBeforeUnmount } from "vue";

/** A `createRafBatch` that drops what is pending when the calling component unmounts. */
export function useRafBatch<T>(onFlush: (value: T) => void) {
  const batch = createRafBatch(onFlush);
  onBeforeUnmount(batch.cancel);
  return batch;
}
