import { defineComponent, h, shallowRef, type Component } from "vue";

/**
 * A component of ours that is loaded when it is rendered first. A failed `defineAsyncComponent`
 * stays empty for as long as it is on the page; this one tells of the failure (`failed`), for the
 * caller to close the dialog, and asks for it again when it is rendered the next time.
 */
export function lazyPart(load: () => Promise<{ default: Component }>) {
  let loaded: Component | undefined;
  return defineComponent({
    emits: { failed: (_error: Error) => true },
    setup(_props, { emit }) {
      const part = shallowRef(loaded);
      if (!loaded) {
        load()
          .then((module) => {
            part.value = loaded = module.default;
          })
          .catch((error: unknown) => {
            emit("failed", error instanceof Error ? error : new Error(String(error)));
          });
      }
      return () => part.value && h(part.value);
    },
  });
}
