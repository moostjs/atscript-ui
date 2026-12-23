import { useRef, type RefObject } from "react";
import { useUnit } from "@atscript/react-form/reactivity";
import { createBusyFocus } from "@atscript/ui-core/form";
import { createWfErrorFocus } from "@atscript/ui-core/wf";
import { useRequiredContext } from "./context";
import { coreOf } from "./form-handle";
import { useWfFormState } from "./use-wf-form";

/**
 * Keeps the keyboard focus in a workflow form of your own markup: across a request, on to the
 * first field of a new step, to the button of an error screen. The ref goes to the element around
 * the step and to the one around the error screen; only one of them is on the page.
 */
export function useWfFocus<E extends HTMLElement = HTMLDivElement>(): RefObject<E | null> {
  const screen = useRef<E>(null);
  const { session } = coreOf(useRequiredContext("useWfFocus"));
  const loading = useWfFormState((state) => state.loading);
  useUnit(
    (live: { loading: boolean }) => {
      const root = () => screen.current;
      // From the moment the request starts, when the screen it leaves is still there, until React
      // has rendered the answer.
      const busy = createBusyFocus(root, () => session.loading.value || live.loading, {
        flush: "sync",
      });
      const error = createWfErrorFocus(session, root);
      return {
        start() {
          const stops = [busy.start(), error.start()];
          return () => stops.forEach((stop) => stop());
        },
      };
    },
    { loading },
    [session],
  );
  return screen;
}
