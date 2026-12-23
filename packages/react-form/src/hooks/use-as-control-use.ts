import { useState } from "react";
import { createControlUse, type ControlUse } from "@atscript/ui-core/form";
import { useLatest } from "./use-latest";

/**
 * For a control of an input with a list or chips: calls `onLeave`, its `onBlur`, once the user has
 * left all of it. Tell it when the input gets and loses the focus, when the list opens and
 * closes, and of an edit by a press.
 */
export function useAsControlUse(onLeave: (() => void) | undefined): ControlUse {
  const latest = useLatest(onLeave);
  const [use] = useState(() => createControlUse(() => latest.current?.()));
  return use;
}
