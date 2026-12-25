import { getUiTexts, type UiT } from "@atscript/ui";
import { compileFieldFn } from "@atscript/ui-fns";
import { toValue, type MaybeRefOrGetter } from "../reactivity";
import type { AsConsentArrayItem, AsPasswordRulesPolicy } from "./types";

/** One password policy, evaluated: its text and whether the password meets it. */
export interface AsPasswordPolicyResult {
  description: string;
  passed: boolean;
}

/** The rule sources a failure was logged for — once each, not on every keystroke. */
const warned = new Set<string>();

function meets(rule: string, password: string, t: UiT): boolean {
  try {
    // A rule is `(password, context?) => boolean`; `compileFieldFn` calls it as
    // `(v, data, context, entry, t)`, so its first argument gets the password.
    return !!compileFieldFn<boolean>(rule)({
      v: password,
      data: {},
      context: {},
      entry: undefined,
      t,
    });
  } catch (err) {
    if (!warned.has(rule)) {
      warned.add(rule);
      console.warn("[atscript-ui] failed to evaluate a password policy", { rule, error: err });
    }
    return false;
  }
}

/**
 * Each password policy with whether `password` meets it — what `AsPasswordRules`
 * shows. The text is the `description`, else the `errorMessage`. A `rule` is compiled with `compileFieldFn`
 * (`@atscript/ui-fns`) and called with the password first and `t` last (the
 * app's texts; the active UI texts when omitted). An empty password meets
 * none; a rule that throws is unmet, logged once per rule.
 */
export function evaluatePasswordPolicies(
  policies: readonly AsPasswordRulesPolicy[] | undefined,
  password: string | undefined,
  t: UiT = getUiTexts().t,
): AsPasswordPolicyResult[] {
  return (policies ?? []).map((policy) => ({
    description: policy.description || policy.errorMessage || "",
    passed: !!password && meets(policy.rule, password, t),
  }));
}

/**
 * The validation rule of a consent group — what `AsConsentArray` validates
 * with: `true` when the value holds the id of every required consent, else the
 * first missing one's `required` message. For the `rules` of a field of your
 * own. Give a function for consents that change, or that arrive later.
 */
export function consentRule(
  consents: MaybeRefOrGetter<readonly AsConsentArrayItem[] | undefined>,
): (value: readonly string[] | undefined) => true | string {
  return (value) => {
    for (const c of toValue(consents) ?? []) {
      if (c.required && !value?.includes(c.id)) return c.required;
    }
    return true;
  };
}
