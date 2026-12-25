import type { AsSsoProvider } from "@atscript/ui-core/aooth";
import type { AsComponentProps } from "@atscript/react-form";

export interface AsSsoProvidersProps extends AsComponentProps<string> {
  /** The providers to choose from. None: the field shows nothing. */
  providers?: readonly AsSsoProvider[] | undefined;
}

export interface UseAsSsoProvidersReturn {
  /** Those with a button of full width. */
  primary: AsSsoProvider[];
  /** Those with `secondary`. */
  secondary: AsSsoProvider[];
  /** The field is disabled or read-only: `select` does nothing. */
  locked: boolean;
  /** Writes the provider's id into the field and runs the field's action (`@ui.form.action`). */
  select: (provider: AsSsoProvider) => void;
}

/** A choice of sign-in providers, where the choice is the action: one press selects and submits. */
export function useAsSsoProviders(props: AsSsoProvidersProps): UseAsSsoProvidersReturn {
  const { providers = [], disabled, readonly, onChange, formAction, onAction } = props;
  const locked = !!disabled || !!readonly;
  return {
    primary: providers.filter((provider) => !provider.secondary),
    secondary: providers.filter((provider) => provider.secondary),
    locked,
    select(provider) {
      if (locked) return;
      onChange(provider.id);
      if (formAction) onAction(formAction.id);
    },
  };
}
