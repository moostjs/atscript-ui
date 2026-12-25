import { useLayoutEffect, useRef, type KeyboardEvent, type RefObject } from "react";
import type { UiT } from "@atscript/ui";
import { useAsLocale } from "@atscript/react-form";
import { useSame } from "@atscript/react-form/internal";
import { useTracked, useUnit } from "@atscript/react-form/reactivity";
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
  /** `finishedPayload` of `useWfFormState`. */
  payload: WfFinished | null;
  /**
   * `response` of `useWfFormState`. A run that waits elsewhere has no payload: `message` is then
   * the one of the answer, else that a message was sent (`UI_WF_SENT`) or that it continues later
   * (`UI_WF_WAITING`).
   */
  response?: unknown;
  /**
   * Your router, for a redirect to a path: `navigate={(url) => navigate(url)}` gets `/home`, as the
   * server sent it. The browser loads a full address, also one of the app's own host, and a path
   * this fails for.
   */
  navigate?: ((url: string) => void | Promise<void>) | undefined;
  /** An action runs: a redirect, a reload or a dismissal. */
  onAction?: ((action: WfActionRequest) => void) | undefined;
  /** The user closed the screen. */
  onDismiss?: (() => void) | undefined;
}

export interface UseWfFinishReturn {
  next: WfNext | null;
  message: WfMessage | null;
  /** The length of the countdown. */
  totalSeconds: number;
  secondsRemaining: number;
  /** The countdown was cancelled: the run ends here. */
  cancelled: boolean;
  /** The button that skips the countdown (`"now"`) or cancels it. */
  skipButton: { readonly label: string; readonly behavior: "now" | "cancel" } | null;
  /** Runs the action now, or cancels the countdown: what the skip button does. */
  skip: () => void;
  cancel: () => void;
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
  const { t } = useAsLocale();
  const create = (live: UseWfFinishOptions & { t: UiT }) => {
    const finish = createWfFinish({
      payload: () => live.payload,
      response: () => live.response,
      t: (id, params) => live.t(id, params),
      navigate: () => live.navigate,
      onAction: (action) => live.onAction?.(action),
      onDismiss: () => live.onDismiss?.(),
      // Once the layout effects of all components have run: a parent's `useNavigate` of React
      // Router goes nowhere before its own. Also when the screen is gone by then: it was the end
      // of the run, and the server says where that leads.
      defer: (run) => queueMicrotask(run),
    });
    const shown = computed(() => ({
      next: finish.next.value,
      message: finish.message.value,
      totalSeconds: finish.totalSeconds.value,
      secondsRemaining: finish.secondsRemaining.value,
      cancelled: finish.autoCancelled.value,
      skipButton: finish.skipScope.value,
      primary: finish.manualPrimary.value,
      options: finish.manualOptions.value,
    }));
    return { ...finish, shown };
  };
  const finish = useUnit(create, { ...others, t, payload: useSame(payload) });
  const shown = useTracked(finish.shown);
  const actionsRef = useRef<HTMLDivElement>(null);
  // With the buttons of each payload: it may come later than the screen.
  useLayoutEffect(() => focusFirstButton(actionsRef.current), [shown.next]);
  const { skipAuto: skip, cancelAuto: cancel, triggerButton: trigger, onKeydown } = finish;
  return {
    ...shown,
    skip,
    cancel,
    trigger,
    onKeyDown: (event) => onKeydown(event.nativeEvent),
    actionsRef,
  };
}
