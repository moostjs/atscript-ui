import type { FormDef } from "@atscript/ui";
import type { Unit } from "../reactivity";
import { createWatcher, startUnits } from "../units";
import type { UseWfFormReturn, WfFormError } from "./session";

/** What an app hears about a workflow form. */
export interface WfEventHandlers {
  loading: (loading: boolean) => void;
  /** The run is over for this client: a finish, or a pause that goes on elsewhere. */
  finished: (response: unknown) => void;
  error: (error: WfFormError) => void;
  /** A step was shown, or its context changed. */
  form: (def: FormDef, context: Record<string, unknown>) => void;
  /** The token the next request sends is another one; `undefined`: none left. */
  token: (token: string | undefined) => void;
}

/** While started, it calls the handlers as the state of `wf` changes; what changed while stopped, at the next start. */
export function createWfEvents(wf: UseWfFormReturn, on: WfEventHandlers): Unit {
  const units = [
    createWatcher(wf.loading, (loading) => on.loading(loading)),
    createWatcher(wf.finished, (finished) => finished && on.finished(wf.response.value)),
    createWatcher(wf.error, (error) => error && on.error(error as WfFormError)),
    createWatcher(
      [wf.formDef, wf.formContext],
      ([def, context]) => def && on.form(def as FormDef, context as Record<string, unknown>),
    ),
    createWatcher(wf.token, (token) => on.token(token)),
  ];
  return { start: () => startUnits(units) };
}
