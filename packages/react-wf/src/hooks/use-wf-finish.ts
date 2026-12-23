import { useLayoutEffect, useRef, useState, type KeyboardEvent, type RefObject } from "react";
import { deepEqual } from "@atscript/ui";
import { useTracked, useUnit } from "@atscript/react-form";
import { computed } from "@atscript/ui-core/reactivity";
import {
  createWfFinish,
  focusFirstButton,
  type WfActionRequest,
  type WfButton,
  type WfFinished,
  type WfMessage,
  type WfNext,
} from "@atscript/ui-core/wf";

export interface UseWfFinishOptions {
  /** `finishedPayload` of `useWfForm`. */
  payload: WfFinished | null;
  /**
   * Goes to the target of a redirect: `navigate={(url) => navigate(url)}` with the `navigate` of
   * your router. Left out, the browser loads the address.
   */
  navigate?: (url: string) => void | Promise<void>;
  /** An action runs: a redirect, a reload or a dismissal. */
  onAction?: (action: WfActionRequest) => void;
  /** The user closed the screen. */
  onDismiss?: () => void;
}

export interface UseWfFinishReturn {
  next: WfNext | null;
  message: WfMessage | null;
  /** The length of the countdown. */
  totalSeconds: number;
  secondsRemaining: number;
  /** The countdown was cancelled: the run ends here. */
  autoCancelled: boolean;
  /** The button that skips the countdown (`"now"`) or cancels it. */
  skipButton: { readonly label: string; readonly behavior: "now" | "cancel" } | null;
  skipAuto: () => void;
  cancelAuto: () => void;
  /** The buttons of a finish the user decides on. */
  primary: WfButton | null;
  options: readonly WfButton[];
  /** Runs the action of a button. */
  trigger: (button: WfButton) => void;
  /** For the element around the screen: Enter presses the primary button, else the first option. */
  onKeyDown: (event: KeyboardEvent) => void;
  /** For the element around the buttons: the first of them gets the focus. */
  actionsRef: RefObject<HTMLDivElement | null>;
}

/**
 * The end of a workflow, as the server declares it: runs a redirect, counts down to one, or offers
 * the buttons. Each payload runs its action once.
 */
export function useWfFinish({ payload, ...others }: UseWfFinishOptions): UseWfFinishReturn {
  const create = (live: UseWfFinishOptions) => {
    const finish = createWfFinish({
      payload: () => live.payload,
      navigate: () => live.navigate,
      onAction: (action) => live.onAction?.(action),
      onDismiss: () => live.onDismiss?.(),
    });
    const shown = computed(() => ({
      next: finish.next.value,
      message: finish.message.value,
      totalSeconds: finish.totalSeconds.value,
      secondsRemaining: finish.secondsRemaining.value,
      autoCancelled: finish.autoCancelled.value,
      skipButton: finish.skipScope.value,
      primary: finish.manualPrimary.value,
      options: finish.manualOptions.value,
    }));
    return { ...finish, shown };
  };
  const finish = useUnit(create, { ...others, payload: useSame(payload) });
  const actionsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => focusFirstButton(actionsRef.current), []);
  const { skipAuto, cancelAuto, triggerButton: trigger, onKeydown } = finish;
  return {
    ...useTracked(finish.shown),
    skipAuto,
    cancelAuto,
    trigger,
    onKeyDown: (event) => onKeydown(event.nativeEvent),
    actionsRef,
  };
}

/** `payload`, or the one before while it says the same: `payload={{ … }}` makes one at every render. */
function useSame(payload: WfFinished | null): WfFinished | null {
  const [held, setHeld] = useState(payload);
  if (held === payload || deepEqual(held, payload)) return held;
  setHeld(payload);
  return payload;
}
