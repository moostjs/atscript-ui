import { useTracked as useTrackedSource } from "./use-tracked";

/**
 * What a function says that reads the state of a form, such as `displayText` of the props or those
 * of `useAsFieldScope`. The component renders again when that changes, and only then:
 *
 * ```tsx
 * const text = useTracked(displayText);
 * ```
 *
 * Called while rendering without this hook, the function says what is so then, and nothing follows it.
 */
export function useTracked<T>(read: () => T): T {
  return useTrackedSource(read);
}
