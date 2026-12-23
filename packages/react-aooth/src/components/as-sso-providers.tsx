import type { AsSsoProvider } from "@atscript/ui-core/aooth";
import { AsFieldShell, useAsLocale } from "@atscript/react-form";
import { useAsSsoProviders, type AsSsoProvidersProps } from "../hooks";

/** Buttons to sign in with a provider: pressing one selects it and runs the field's action. */
export function AsSsoProviders(props: AsSsoProvidersProps) {
  const { t } = useAsLocale();
  const { primary, secondary, select } = useAsSsoProviders(props);
  if (!primary.length && !secondary.length) return null;
  const buttons = (providers: AsSsoProvider[], className: string) =>
    providers.map((provider) => (
      <button
        key={provider.id}
        type="button"
        className={className}
        disabled={props.disabled}
        onClick={() => select(provider)}
      >
        {provider.icon && (
          <span className={`${provider.icon} as-sso-provider-icon`} aria-hidden="true" />
        )}
        <span>{provider.text}</span>
      </button>
    ));
  return (
    // Without the action's own link: it would submit no provider.
    <AsFieldShell {...props} chromeless formAction={undefined} fieldClass="as-sso-providers">
      <div className="as-sso-providers-stack">
        {primary.length > 0 && (
          <div className="as-sso-providers-primary">{buttons(primary, "as-sso-provider-btn")}</div>
        )}
        {primary.length > 0 && secondary.length > 0 && (
          <div className="as-sso-providers-divider">
            <span>{t("UI_AOOTH_OR")}</span>
          </div>
        )}
        {secondary.length > 0 && (
          <div className="as-sso-providers-secondary">
            {buttons(secondary, "as-sso-provider-chip")}
          </div>
        )}
      </div>
    </AsFieldShell>
  );
}
