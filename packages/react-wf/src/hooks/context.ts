import { createContext } from "react";
import type { WfFormState } from "./use-wf-form";

export const WfFormContext = createContext<WfFormState | null>(null);
