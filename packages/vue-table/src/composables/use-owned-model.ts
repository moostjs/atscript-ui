import { ref, toRaw, watch, type Ref } from "vue";
import { deepClone, deepEqual } from "@atscript/ui";
import { createModel } from "@atscript/ui-core/table";

/**
 * A `defineModel` whose changes the table reads back at once. That of Vue has them after the parent
 * has rendered, and the table writes one model and asks for rows with all of them in between.
 */
export function useOwnedModel<T>(model: Ref<T>): Ref<T> {
  const copy = (value: T) => deepClone(value, toRaw);
  let telling = false;
  const own = createModel(ref(copy(model.value)) as Ref<T>, model.value, {
    same: deepEqual,
    copy,
    tell(value) {
      telling = true;
      model.value = value;
      telling = false;
    },
  });
  // Without `v-model` the model has at once what it is told: that is no value of the page.
  watch(model, (value) => telling || own.take(value), { flush: "sync" });
  return own.ref;
}
