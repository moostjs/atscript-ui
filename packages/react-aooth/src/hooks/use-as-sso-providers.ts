import type { AsSsoProvider } from "@atscript/ui-core/aooth";
import type { TAsComponentProps } from "@atscript/react-form";

export interface AsSsoProvidersProps extends TAsComponentProps<string> {
  /** The providers to choose from. None: the field shows nothing. */
  providers?: readonly AsSsoProvider[] | undefined;
}

export interface UseAsSsoProvidersReturn {
  /** Those with a button of full width. */
  primary: AsSsoProvider[];
  /** Those with `secondary`. */
  secondary: AsSsoProvider[];
  /** Writes the provider's id into the field and runs the field's action (`@ui.form.action`). */
  select: (provider: AsSsoProvider) => void;
}

/** A choice of sign-in providers, where the choice is the action: one press selects and submits. */
export function useAsSsoProviders(props: AsSsoProvidersProps): UseAsSsoProvidersReturn {
  const { providers = [], disabled, onChange, formAction, onAction } = props;
  return {
    primary: providers.filter((provider) => !provider.secondary),
    secondary: providers.filter((provider) => provider.secondary),
    select(provider) {
      if (disabled) return;
      onChange(provider.id);
      if (formAction) onAction(formAction.id);
    },
  };
}
