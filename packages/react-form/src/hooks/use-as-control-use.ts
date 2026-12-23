import { useState } from "react";
import { createControlUse, type ControlUse } from "@atscript/ui-core/form";
import { useLatest } from "./use-latest";

/** What to call as the user goes through the control. */
export interface UseAsControlUseReturn extends ControlUse {}

/**
 * For a control of an input with a list or chips: calls `onLeave`, its `onBlur`, once the user has
 * left all of it. Tell it when the input gets and loses the focus, when the list opens and
 * closes, and of an edit by a press.
 */
export function useAsControlUse(onLeave: (() => void) | undefined): UseAsControlUseReturn {
  const latest = useLatest(onLeave);
  const [use] = useState(() => createControlUse(() => latest.current?.()));
  return use;
}
