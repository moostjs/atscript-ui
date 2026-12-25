import { createContext, use } from "react";
import type { AsWfFormHandle } from "./form-handle";

export const WfFormContext = createContext<AsWfFormHandle | null>(null);

/** The form around the caller; `hook` is named in the error of a caller outside one. */
export function useRequiredContext(hook: string): AsWfFormHandle {
  const wf = use(WfFormContext);
  if (!wf) throw new Error(`[atscript-ui] ${hook} works inside <AsWfForm> or <AsWfRoot> only.`);
  return wf;
}
