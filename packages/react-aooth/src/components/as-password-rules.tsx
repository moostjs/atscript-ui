import { evaluatePasswordPolicies, type AsPasswordRulesPolicy } from "@atscript/ui-core/aooth";
import { AsFieldShell, useAsLocale, type TAsComponentProps } from "@atscript/react-form";

export interface AsPasswordRulesProps extends TAsComponentProps {
  /** The policies of the server. None: the field shows nothing. */
  policies?: readonly AsPasswordRulesPolicy[] | undefined;
  /** The password as it is typed. */
  password?: string | undefined;
}

/** Which password policies the password meets, as it is typed. */
export function AsPasswordRules(props: AsPasswordRulesProps) {
  const { t } = useAsLocale();
  const results = evaluatePasswordPolicies(props.policies, props.password, t);
  if (!results.length) return null;
  return (
    <AsFieldShell {...props} chromeless fieldClass="as-password-rules">
      <div className="as-password-rules-list">
        {results.map(({ description, passed }, index) => (
          // The list comes from the server as a whole.
          <div key={index} className="as-password-rules-row" data-passed={passed}>
            <span className="as-password-rules-icon" aria-hidden="true" />
            <span className="as-password-rules-text">{description}</span>
          </div>
        ))}
      </div>
    </AsFieldShell>
  );
}
