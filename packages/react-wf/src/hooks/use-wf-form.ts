import { use, useCallback } from "react";
import type { FormDef } from "@atscript/ui";
import type { OrUndefined } from "@atscript/react-form/internal";
import { useAsUnitTexts, useTracked, useUnit } from "@atscript/react-form/reactivity";
import {
  createWfEvents,
  createWfSession,
  type UseWfFormOptions as SessionOptions,
  type WfFormError,
} from "@atscript/ui-core/wf";
import { useRequiredContext, WfFormContext } from "./context";
import { coreOf, createWfFormHandle, type AsWfFormHandle, type AsWfFormState } from "./form-handle";
import { createLinkCheck } from "./link-check";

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
 * A workflow form without any look: it starts the workflow when the component is on the page and
 * sends what the user does. Returns its handle, the same object on every render; what it shows is
 * read with `useWfFormState`.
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
export function useWfForm(options: UseWfFormOptions): AsWfFormHandle {
  const texts = useAsUnitTexts();
  return useUnit((live: UseWfFormOptions) => {
    const session = createWfSession(live, { texts });
    const events = createWfEvents(session.wf, {
      loading: (loading) => live.onLoading?.(loading),
      finished: (response) => live.onFinished?.(response),
      error: (error) => live.onError?.(error),
      form: (def, context) => live.onForm?.(def, context),
      token: (token) => live.onToken?.(token),
    });
    const checkLink = createLinkCheck(live);
    return {
      handle: createWfFormHandle(session.wf),
      start() {
        checkLink();
        const stops = [events.start(), session.start()];
        return () => stops.forEach((stop) => stop());
      },
    };
  }, options).handle;
}

/** The handle of the workflow form around the caller, for its functions: see {@link AsWfFormHandle}. */
export function useWfFormContext(): AsWfFormHandle {
  return useRequiredContext("useWfFormContext");
}

/**
 * What a workflow form shows, as plain values. With `select` the component renders again only when
 * the selected value changes:
 *
 * ```tsx
 * const loading = useWfFormState((state) => state.loading);
 * ```
 *
 * `wf`: its handle; left out, the form around the component, inside `<AsWfForm>` or `<AsWfRoot>`.
 */
export function useWfFormState(select?: undefined, wf?: AsWfFormHandle): AsWfFormState;
export function useWfFormState<R>(select: (state: AsWfFormState) => R, wf?: AsWfFormHandle): R;
export function useWfFormState(
  select?: (state: AsWfFormState) => unknown,
  wf?: AsWfFormHandle,
): unknown {
  const around = use(WfFormContext);
  const handle = wf ?? around;
  if (!handle)
    throw new Error(
      "[atscript-ui] useWfFormState needs a form: pass its handle, or call it inside.",
    );
  const { shown } = coreOf(handle);
  const read = useCallback(() => (select ? select(shown.value) : shown.value), [select, shown]);
  return useTracked(read);
}
