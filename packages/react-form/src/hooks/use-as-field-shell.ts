import { useState, type FocusEvent } from "react";
import { formatIndexedLabelParts } from "@atscript/ui";
import {
  createEditingHold,
  fieldShellView,
  type FieldShellProps,
  type FieldShellView,
} from "@atscript/ui-core/form";
import type { TAsComponentProps } from "../components/types";
import type { OrUndefined } from "../or-undefined";
import { useAsPosition } from "./context";
import { useTracked, useUnit } from "./use-tracked";

/** What the shell of a field goes by: some of the props of its component. */
export interface UseAsFieldShellOptions
  extends OrUndefined<Omit<FieldShellProps, "model">>, Pick<TAsComponentProps, "isSet"> {}

export interface UseAsFieldShellReturn extends FieldShellView {
  /** The label, and the `#2` of a row. */
  labelParts: ReturnType<typeof formatIndexedLabelParts>;
  /** For the element around the input: the shell has to know whether focus is in it. */
  inputRowProps: {
    onFocus: () => void;
    onBlur: (event: FocusEvent<HTMLElement>) => void;
  };
}

/**
 * What stands around the input of a field: whether the "Not set" placeholder takes its place,
 * which buttons it has, whether it is marked as changed. `<AsFieldShell>` is this hook with our
 * markup.
 */
export function useAsFieldShell(props: UseAsFieldShellOptions): UseAsFieldShellReturn {
  const { editing: container } = useAsPosition();
  const hold = useUnit(() => createEditingHold(container), undefined, [container]);
  const editing = useTracked(hold.editing);
  const [dirtyBefore, setDirtyBefore] = useState(false);
  const view = fieldShellView(props, { isSet: props.isSet, editing, dirtyBefore });
  if (!view.held && view.dirty !== dirtyBefore) setDirtyBefore(view.dirty);
  return {
    ...view,
    labelParts: formatIndexedLabelParts(props.label, props.arrayIndex),
    // React's onFocus and onBlur bubble, as `focusin` and `focusout` do.
    inputRowProps: { onFocus: hold.onFocusin, onBlur: hold.onFocusout },
  };
}
