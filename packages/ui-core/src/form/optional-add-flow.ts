import type { AsNestedSectionsStore } from "./sections-store";

/**
 * Options for `useAsOptionalAddFlow`.
 *
 * The composable consolidates the "toggle optional → register with the
 * nested-sections store → focus first new field" choreography that
 * structured-field defaults (AsObject, AsArray, AsTuple, AsUnion) repeat
 * every time the user clicks an empty-state Add affordance, an Add Item
 * button, or a variant picker.
 */
export interface UseAsOptionalAddFlowOptions {
  /**
   * Absolute dotted path to the field — used as the nested-sections-store
   * key. Read via a getter so the composable always reads the latest value
   * (the path can change when the field is rendered inside a union and the
   * variant switches).
   */
  path: () => string | undefined;
}

/**
 * `action` that also opens the field's section in the form's store (`store`;
 * without one only the action runs), so a section it brings in renders open and
 * its first input can take focus.
 */
export function openingSection(
  store: AsNestedSectionsStore | undefined,
  { path }: UseAsOptionalAddFlowOptions,
  action: () => void,
): () => void {
  return () => {
    action();
    const at = path();
    if (at) store?.setOpen(at, true);
  };
}
