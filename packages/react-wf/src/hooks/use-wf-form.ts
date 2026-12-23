import { use, type SyntheticEvent } from "react";
import type { FormDef } from "@atscript/ui";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import { computed, type ComputedRef } from "@atscript/ui-core/reactivity";
import {
  createWfEvents,
  createWfSession,
  type UseWfFormOptions as SessionOptions,
  type UseWfFormReturn as SessionState,
  type WfFinished,
  type WfFormError,
} from "@atscript/ui-core/wf";
import { WfFormContext } from "./context";
import { createLinkCheck } from "./link-check";

type Actions = Pick<
  SessionState,
  "submit" | "action" | "actionWithData" | "dispatchAction" | "retry"
>;

/** Everything a workflow form asks for but its look. It may be another object at every render. */
export interface UseWfFormOptions extends OrUndefined<SessionOptions> {
  /** The run is over for this page: a finish, or a pause that goes on elsewhere (an email). */
  onFinished?: ((response: unknown) => void) | undefined;
  /** A request failed or was refused. `status` 410 with `expired`: the run is dead. */
  onError?: ((error: WfFormError) => void) | undefined;
  /** A step was shown, or its context changed. */
  onForm?: ((def: FormDef, context: Record<string, unknown>) => void) | undefined;
  onLoading?: ((loading: boolean) => void) | undefined;
  /** The token the next request sends changed; `undefined`: none left. Never with cookie transport. */
  onToken?: ((token: string | undefined) => void) | undefined;
}

/**
 * A workflow form as it is now, as plain values, and what to do with it. The functions may be
 * called at any time, also as a handler: `onClick={wf.restart}`.
 */
export interface UseWfFormReturn extends Actions {
  /** The step's form; `null` before the first answer and after the run. */
  readonly formDef: FormDef | null;
  /** The step's data in its container, `{ value }`: the form edits it in place. */
  readonly formData: Record<string, unknown> | null;
  /** What the server passes on to the step (`@wf.context.pass`). */
  readonly formContext: Record<string, unknown>;
  /** The server's errors of the step, by path. */
  readonly errors: Record<string, string>;
  /** Another number for each new step: the `key` of its form. */
  readonly formKey: number;
  readonly loading: boolean;
  /** The run is over for this page. */
  readonly finished: boolean;
  /** The answer that ended it. */
  readonly response: unknown;
  /** The same as the finish the server declares; `null` while running and after a pause. */
  readonly finishedPayload: WfFinished | null;
  readonly error: WfFormError | null;
  /** The run is dead (`410`): nothing goes out until `restart()`. */
  readonly expired: boolean;
  /** The token the next request sends; `undefined` with cookie transport and once the run is over. */
  readonly token: string | undefined;
  /** Starts the workflow, or goes on with its run. For `autoStart: false`. */
  start: (input?: Record<string, unknown> | SyntheticEvent) => Promise<void>;
  /**
   * Starts over with a new run: with `input`, else the one of the options, and with the link unless
   * that is dead. As a handler (`onClick={wf.restart}`) it ignores the event.
   */
  restart: (input?: Record<string, unknown> | SyntheticEvent) => Promise<void>;
  /** Whether the step declares the action `name`: whether to show a button of yours for it. */
  supportsAction: (name: string) => boolean;
  /** @internal */
  readonly [STATE]: WfFormState;
}

const STATE = Symbol("react-wf.state");

/** What a root hands down: one object, the same for as long as the form is. */
export interface WfFormState {
  /** The session of the core, whose state is refs. */
  session: SessionState;
  shown: ComputedRef<UseWfFormReturn>;
}

/** The state behind what {@link useWfForm} returned. */
export const stateOf = (wf: UseWfFormReturn): WfFormState => wf[STATE];

/**
 * A workflow form without any look: it starts the workflow when the component is on the page,
 * shows each step's form, and sends what the user does.
 *
 * ```tsx
 * const wf = useWfForm({ path: "/api/wf", name: "auth/login", onFinished: () => navigate("/") });
 * return <AsWfForm wf={wf} types={types} />;
 * ```
 *
 * One run per component: the options may change at every render, and the next request reads the
 * new ones, but none starts another run. For another workflow give the component another `key`.
 * `tokenTransport`, `tokenName`, `wfidName`, `persistToken` and its key are read once.
 */
export function useWfForm(options: UseWfFormOptions): UseWfFormReturn {
  const texts = useAsUnitTexts();
  const { shown } = useUnit((live: UseWfFormOptions) => {
    const session = createWfSession(live, { texts });
    const { wf } = session;
    const events = createWfEvents(wf, {
      loading: (loading) => live.onLoading?.(loading),
      finished: (response) => live.onFinished?.(response),
      error: (error) => live.onError?.(error),
      form: (def, context) => live.onForm?.(def, context),
      token: (token) => live.onToken?.(token),
    });
    const checkLink = createLinkCheck(live);
    const state: WfFormState = { session: wf, shown: computed(() => showing(state)) };
    return {
      ...state,
      start() {
        checkLink();
        const stops = [events.start(), session.start()];
        return () => stops.forEach((stop) => stop());
      },
    };
  }, options);
  return useTracked(shown);
}

function showing(state: WfFormState): UseWfFormReturn {
  const { session } = state;
  // The session itself tells an event from an input.
  const { start, restart } = session as Pick<UseWfFormReturn, "start" | "restart">;
  const { submit, action, actionWithData, dispatchAction, retry } = session;
  const formDef = session.formDef.value;
  return {
    formDef,
    formData: session.formData.value,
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
    start,
    restart,
    submit,
    action,
    actionWithData,
    dispatchAction,
    retry,
    // Another function for another step: what was rendered with it is rendered again.
    supportsAction: (name) => session.supportsAction(name),
    [STATE]: state,
  };
}

/**
 * The workflow form around the component, inside `<AsWfForm>` or `<AsWfRoot>`. With `select` the
 * component renders again only when the selected value changes:
 *
 * ```tsx
 * const loading = useWfFormContext((wf) => wf.loading);
 * ```
 */
export function useWfFormContext(): UseWfFormReturn;
export function useWfFormContext<R>(select: (wf: UseWfFormReturn) => R): R;
export function useWfFormContext(select?: (wf: UseWfFormReturn) => unknown): unknown {
  const { shown } = useWfFormState("useWfFormContext");
  return useTracked(() => (select ? select(shown.value) : shown.value));
}

/** The form around the caller; `hook` is named in the error of a caller outside one. */
export function useWfFormState(hook: string): WfFormState {
  const state = use(WfFormContext);
  if (!state) throw new Error(`${hook} works inside <AsWfForm> or <AsWfRoot> only.`);
  return state;
}
