import { useState } from "react";
import { shallowRef, type Ref } from "@atscript/ui-core/reactivity";

/** An element for a unit of the core: `ref` goes to the element, `el` to the unit. */
export function useElement<E extends HTMLElement = HTMLElement>(): {
  ref: (element: E | null) => void;
  el: Ref<E | null>;
} {
  const [held] = useState(() => {
    const el = shallowRef<E | null>(null);
    return {
      el,
      ref(element: E | null) {
        el.value = element;
      },
    };
  });
  return held;
}
