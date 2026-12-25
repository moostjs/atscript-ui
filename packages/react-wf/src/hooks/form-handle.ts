import type { SyntheticEvent } from "react";
import type { FormDef } from "@atscript/ui";
import { computed, type ComputedRef } from "@atscript/ui-core/reactivity";
import type {
  UseWfFormReturn as SessionState,
  WfFinished,
  WfFormError,
} from "@atscript/ui-core/wf";

/** What a workflow form shows, as plain values. Read it with `useWfFormState`. */
export interface AsWfFormState {
  /** The step's form; `null` before the first answer and after the run. */
  readonly formDef: FormDef | null;
  /** The step's data in its container, `{ value }`: the form edits it in place. */
  readonly formData: { value: unknown } | null;
  /** What the server passes on to the step (`@wf.context.pass`). */
  readonly formContext: Record<string, unknown>;
  /** The server's errors of the step, by path. */
  readonly errors: Record<string, string>;
  /** Another number for each new step: the `key` of its form. */
  readonly formKey: number;
  readonly loading: boolean;
  /** The run is over for this page. */
  readonly finished: boolean;
  /** The answer that ended it; `null` while a run goes on. */
  readonly response: unknown;
  /** The same as the finish the server declares; `null` while running and after a pause. */
  readonly finishedPayload: WfFinished | null;
  readonly error: WfFormError | null;
  /** The run is dead (`410`): nothing goes out until `restart()`. */
  readonly expired: boolean;
  /** The token the next request sends; `undefined` with cookie transport and once the run is over. */
  readonly token: string | undefined;
  /** Whether the step declares the action `name`: whether to show a button of yours for it. */
  readonly supportsAction: (name: string) => boolean;
}

/**
 * A workflow form, from `useWfForm`: what to do with it. The object is the same for the life of
 * the component that made it, and its functions may be called at any time, also as a handler:
 * `onClick={wf.restart}`. What the form shows is read with `useWfFormState`.
 */
export interface AsWfFormHandle extends Pick<
  SessionState,
  "submit" | "action" | "actionWithData" | "dispatchAction" | "retry" | "supportsAction"
> {
  /**
   * Starts the workflow, or goes on with its run. For `autoStart: false`. `input` goes out only with
   * a new run; to answer the step of a run that goes on, await this and call `submit(data)`.
   */
  start: (input?: Record<string, unknown> | SyntheticEvent) => Promise<void>;
  /**
   * Starts over: with the link, unless that is dead, else with a new run. Only the new run gets
   * `input`, or the one of the options. As a handler (`onClick={wf.restart}`) it ignores the event.
   */
  restart: (input?: Record<string, unknown> | SyntheticEvent) => Promise<void>;
  /** What the form shows now. For an event handler; while rendering, `useWfFormState`. */
  getState: () => AsWfFormState;
  /** @internal */
  readonly [CORE]: AsWfFormCore;
}

const CORE = Symbol("react-wf.core");

/** What the hooks of a workflow form read, and the app does not get. */
export interface AsWfFormCore {
  /** The session of the core, whose state is refs. */
  session: SessionState;
  /** {@link AsWfFormState}, a new object after each change. */
  shown: ComputedRef<AsWfFormState>;
}

export const coreOf = (wf: Pick<AsWfFormHandle, typeof CORE>): AsWfFormCore => wf[CORE];

export function createWfFormHandle(session: SessionState): AsWfFormHandle {
  // The session itself tells an event from an input.
  const { start, restart } = session as Pick<AsWfFormHandle, "start" | "restart">;
  const { submit, action, actionWithData, dispatchAction, retry, supportsAction } = session;
  const shown = computed(() => showing(session));
  return {
    start,
    restart,
    submit,
    action,
    actionWithData,
    dispatchAction,
    retry,
    supportsAction,
    getState: () => shown.value,
    [CORE]: { session, shown },
  };
}

const showing = (session: SessionState): AsWfFormState => ({
  formDef: session.formDef.value,
  formData: session.formData.value as { value: unknown } | null,
  formContext: session.formContext.value,
  errors: session.errors.value,
  formKey: session.formKey.value,
  loading: session.loading.value,
  finished: session.finished.value,
  response: session.response.value,
  finishedPayload: session.finishedPayload.value,
  error: session.error.value as WfFormError | null,
  expired: session.expired.value,
  token: session.token.value,
  // Another function after each change: what was rendered with it is rendered again.
  supportsAction: (name) => session.supportsAction(name),
});
