import { createUnionField, type UseAsUnionReturn } from "@atscript/ui-core/form";
import type { TAsComponentProps } from "../components/types";
import { useFormContext } from "./use-form-context";

export type { UseAsUnionReturn } from "@atscript/ui-core/form";

/**
 * Composable for union field state. Switching variants stashes per-index data so toggling back
 * restores user's work instead of fresh defaults. A locked union — disabled or read-only, its
 * own or a parent's (as `useAsArray`) — keeps its variant: `changeVariant` does nothing.
 */
export function useAsUnion(props: TAsComponentProps): UseAsUnionReturn {
  const { form, scope } = useFormContext("useAsUnion");
  return createUnionField(form, scope, props);
}
