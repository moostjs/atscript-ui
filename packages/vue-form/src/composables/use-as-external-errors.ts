import {
  createExternalErrors,
  type UseAsExternalErrorsOptions,
  type UseAsExternalErrorsReturn,
} from "@atscript/ui-core/form";

export type { UseAsExternalErrorsOptions, UseAsExternalErrorsReturn };

/**
 * Local dismissal state for externally-supplied errors (`createExternalErrors`),
 * followed for the lifetime of the calling component. It does NOT call
 * `provide()`: the owning form composable wires `dismissAt` into the form's
 * inject contract.
 */
export function useAsExternalErrors(
  options: UseAsExternalErrorsOptions,
): UseAsExternalErrorsReturn {
  const errors = createExternalErrors(options);
  errors.start();
  return errors;
}
